import cors from "@fastify/cors";
import {
  CreateDevProfileRequestSchema,
  CreateSessionRequestSchema,
} from "@phonex/shared/api";
import Fastify, { type FastifyReply } from "fastify";
import { ZodError } from "zod";

import { env } from "./env.js";
import {
  checkDatabase,
  createPracticeSession,
  ensureDevProfile,
  getPracticeSession,
  resetDevData,
  serializeProfile,
  serializeSession,
} from "./services/practice.js";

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
