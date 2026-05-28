import cors from "@fastify/cors";
import {
  CreateDevProfileRequestSchema,
  CreateSessionRequestSchema,
  PrewarmAudioAssetsRequestSchema,
  SessionAppAudioEventRequestSchema,
} from "@phonex/shared/api";
import Fastify, { type FastifyReply } from "fastify";
import { ZodError } from "zod";

import { env } from "./env.js";
import {
  AudioFileMissingError,
  AudioInputError,
  AudioProviderError,
  getAudioAssetById,
  openAudioAssetStream,
  prewarmAudioAssets,
} from "./services/audio.js";
import {
  advanceToNextActivity,
  getActivityById,
  getOrCreateCurrentActivity,
  navigateToPreviousActivity,
  serializeActivity,
  serializeActivityResponse,
} from "./services/activities.js";
import { recordAppAudioLifecycle } from "./services/conductorState.js";
import {
  checkDatabase,
  createPracticeSession,
  DEV_PROFILE_ID,
  ensureDevProfile,
  getPracticeSession,
  resetDevData,
  serializeProfile,
  serializeSession,
} from "./services/practice.js";
import {
  createRealtimeCall,
  RealtimeInputError,
  RealtimeProviderError,
} from "./services/realtime.js";
import { sessionEventHub } from "./services/sessionEvents.js";
import {
  sendRealtimeAppAudioCompleteHandoff,
  sendRealtimeOverrideHandoff,
} from "./services/sideband.js";
import { listRecentToolEvents, serializeToolEvent } from "./services/toolEvents.js";
import { getPracticeStateSnapshot } from "./services/practiceState.js";

function sendError(reply: FastifyReply, statusCode: number, error: string, detail?: string) {
  return reply.code(statusCode).send({
    error,
    ...(detail ? { detail } : {}),
  });
}

function zodDetail(error: ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

export function createServer() {
  const app = Fastify({
    logger: true,
  });

  app.register(cors, {
    origin: true,
  });

  app.addContentTypeParser(
    ["application/sdp", "text/plain"],
    { parseAs: "string" },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.get("/health", async (_request, reply) => {
    try {
      await checkDatabase();
      return reply.send({
        ok: true,
        database: "connected",
        service: "phonex-server",
      });
    } catch (error) {
      requestLogError(error);
      return sendError(reply, 503, "database_unavailable", "Could not reach local Postgres.");
    }
  });

  app.post("/api/profiles/dev", async (request, reply) => {
    const parsed = CreateDevProfileRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "invalid_request", zodDetail(parsed.error));
    }

    const profile = await ensureDevProfile(parsed.data?.label);
    return reply.send({
      profile: serializeProfile(profile),
    });
  });

  app.post("/api/sessions", async (request, reply) => {
    const parsed = CreateSessionRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "invalid_request", zodDetail(parsed.error));
    }

    try {
      const sessionInput: { profileId?: string; mode?: string } = {};
      if (parsed.data?.profileId) sessionInput.profileId = parsed.data.profileId;
      if (parsed.data?.mode) sessionInput.mode = parsed.data.mode;

      const session = await createPracticeSession(sessionInput);

      return reply.code(201).send({
        session: serializeSession(session),
      });
    } catch (error) {
      return sendError(
        reply,
        404,
        "profile_not_found",
        error instanceof Error ? error.message : "Profile not found.",
      );
    }
  });

  app.get("/api/sessions/:sessionId", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    const session = await getPracticeSession(sessionId);
    if (!session) {
      return sendError(reply, 404, "session_not_found");
    }

    return reply.send({
      session: serializeSession(session),
    });
  });

  app.get("/api/sessions/:sessionId/activity", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    try {
      const bundle = await getOrCreateCurrentActivity(sessionId);
      return reply.send(await serializeActivityResponse(bundle));
    } catch (error) {
      return sendError(
        reply,
        404,
        "session_not_found",
        error instanceof Error ? error.message : "Session not found.",
      );
    }
  });

  app.get("/api/sessions/:sessionId/events", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    const session = await getPracticeSession(sessionId);
    if (!session) {
      return sendError(reply, 404, "session_not_found");
    }
    if (session.profileId !== DEV_PROFILE_ID) {
      return sendError(reply, 403, "session_events_not_available");
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const unsubscribe = sessionEventHub.subscribe(session.id, reply.raw);
    const heartbeat = setInterval(() => {
      reply.raw.write(`: heartbeat ${Date.now()}\n\n`);
    }, 25000);

    request.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.get("/api/sessions/:sessionId/tool-events", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    const session = await getPracticeSession(sessionId);
    if (!session) {
      return sendError(reply, 404, "session_not_found");
    }
    if (session.profileId !== DEV_PROFILE_ID) {
      return sendError(reply, 403, "tool_events_not_available");
    }

    const events = await listRecentToolEvents(session.id);
    return reply.send({
      events: events.map(serializeToolEvent),
    });
  });

  app.post("/api/sessions/:sessionId/app-audio-event", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    const parsed = SessionAppAudioEventRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "invalid_request", zodDetail(parsed.error));
    }

    const session = await getPracticeSession(sessionId);
    if (!session) {
      return sendError(reply, 404, "session_not_found");
    }
    if (session.profileId !== DEV_PROFILE_ID) {
      return sendError(reply, 403, "app_audio_events_not_available");
    }

    recordAppAudioLifecycle({
      activityId: parsed.data.activityId,
      error: parsed.data.error,
      event: parsed.data.event,
      sequenceId: parsed.data.sequenceId,
      sessionId: session.id,
    });

    const debugPatch = {
      kind: "debug_event",
      sessionId: session.id,
      message: `App audio ${parsed.data.event}: ${parsed.data.source}${parsed.data.label ? ` (${parsed.data.label})` : ""}.`,
      severity: parsed.data.event === "failed" ? "warning" : "info",
    } as const;
    sessionEventHub.publishPatch(
      typeof parsed.data.stateRevision === "number"
        ? {
            ...debugPatch,
            stateRevision: parsed.data.stateRevision,
          }
        : debugPatch,
    );

    if (parsed.data.event === "completed" && parsed.data.source.startsWith("ui_patch:")) {
      await sendRealtimeAppAudioCompleteHandoff({
        activityId: parsed.data.activityId,
        sequenceId: parsed.data.sequenceId,
        sessionId: session.id,
      });
    }

    return reply.send({
      ok: true,
      currentState: await getPracticeStateSnapshot({
        sessionId: session.id,
        nextExpectedAction:
          parsed.data.event === "completed" ? "advance_after_success" : "wait_for_student",
      }),
    });
  });

  app.post("/api/sessions/:sessionId/activity/next", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    try {
      const bundle = await advanceToNextActivity(sessionId);
      const response = await serializeActivityResponse(bundle);
      sessionEventHub.publishPatch({
        kind: "show_activity",
        sessionId,
        stateRevision: response.session.stateRevision,
        activity: response.activity,
        debug: response.debug,
        cue: `Let's practice ${response.activity.wordPlan.displayWord}.`,
      });
      await sendRealtimeOverrideHandoff({
        sessionId,
        direction: "next",
      });
      return reply.send(response);
    } catch (error) {
      return sendError(
        reply,
        404,
        "session_not_found",
        error instanceof Error ? error.message : "Session not found.",
      );
    }
  });

  app.post("/api/sessions/:sessionId/activity/previous", async (request, reply) => {
    const params = request.params as { sessionId?: string };
    const sessionId = params.sessionId;

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    try {
      const bundle = await navigateToPreviousActivity(sessionId);
      const response = await serializeActivityResponse(bundle);
      sessionEventHub.publishPatch({
        kind: "show_activity",
        sessionId,
        stateRevision: response.session.stateRevision,
        activity: response.activity,
        debug: response.debug,
        cue: `Let's practice ${response.activity.wordPlan.displayWord}.`,
      });
      await sendRealtimeOverrideHandoff({
        sessionId,
        direction: "previous",
      });
      return reply.send(response);
    } catch (error) {
      return sendError(
        reply,
        404,
        "session_not_found",
        error instanceof Error ? error.message : "Session not found.",
      );
    }
  });

  app.get("/api/activities/:activityId", async (request, reply) => {
    const params = request.params as { activityId?: string };
    const activityId = params.activityId;

    if (!activityId) {
      return sendError(reply, 400, "missing_activity_id");
    }

    const activity = await getActivityById(activityId);
    if (!activity) {
      return sendError(reply, 404, "activity_not_found");
    }

    return reply.send({
      activity: await serializeActivity(activity),
    });
  });

  app.get("/api/audio-assets/:audioAssetId", async (request, reply) => {
    const params = request.params as { audioAssetId?: string };
    const audioAssetId = params.audioAssetId;

    if (!audioAssetId) {
      return sendError(reply, 400, "missing_audio_asset_id");
    }

    try {
      const asset = await getAudioAssetById(audioAssetId);
      if (!asset) {
        return sendError(reply, 404, "audio_asset_not_found");
      }

      const stream = await openAudioAssetStream(asset);
      return reply
        .header("Content-Type", asset.mimeType)
        .header("Cache-Control", "private, max-age=31536000, immutable")
        .send(stream);
    } catch (error) {
      if (error instanceof AudioFileMissingError) {
        return sendError(reply, 410, "audio_file_missing", error.message);
      }

      throw error;
    }
  });

  app.post("/api/audio-assets/prewarm", async (request, reply) => {
    const parsed = PrewarmAudioAssetsRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "invalid_request", zodDetail(parsed.error));
    }

    try {
      const input: { activityId?: string; word?: string } = {};
      if (parsed.data.activityId) input.activityId = parsed.data.activityId;
      if (parsed.data.word) input.word = parsed.data.word;

      return reply.send(await prewarmAudioAssets(input));
    } catch (error) {
      if (error instanceof AudioInputError) {
        return sendError(reply, 404, "audio_plan_not_found", error.message);
      }

      if (error instanceof AudioProviderError) {
        return sendError(reply, 503, "audio_generation_unavailable", error.message);
      }

      throw error;
    }
  });

  app.post("/api/realtime/call", async (request, reply) => {
    const query = request.query as { sessionId?: string };
    const sessionId = query.sessionId;
    const sdpOffer = typeof request.body === "string" ? request.body : "";

    if (!sessionId) {
      return sendError(reply, 400, "missing_session_id");
    }

    try {
      const realtimeCall = await createRealtimeCall({
        sessionId,
        sdpOffer,
      });

      request.log.info(
        {
          callId: realtimeCall.callId,
          model: realtimeCall.model,
          sessionId: realtimeCall.sessionId,
        },
        "Created Realtime call",
      );

      return reply.send(realtimeCall);
    } catch (error) {
      if (error instanceof RealtimeInputError) {
        const isMissingSession = error.message.startsWith("Session not found:");
        return sendError(
          reply,
          isMissingSession ? 404 : 400,
          isMissingSession ? "realtime_session_not_found" : "invalid_realtime_request",
          error.message,
        );
      }

      if (error instanceof RealtimeProviderError) {
        request.log.error({ error }, "Realtime provider call failed");
        return sendError(reply, 503, "realtime_unavailable", error.message);
      }

      throw error;
    }
  });

  app.post("/api/dev/reset", async (_request, reply) => {
    if (env.NODE_ENV === "production") {
      return sendError(reply, 403, "not_available_in_production");
    }

    await resetDevData();
    return reply.send({ ok: true });
  });

  return app;
}

function requestLogError(error: unknown): void {
  if (error instanceof Error) {
    console.error(error.message);
    return;
  }

  console.error(error);
}
