import { z } from "zod";

import type { UiPatch } from "@phonex/shared/api";
import {
  WordPlanSchema,
  type Activity,
  type ActivityDebug,
  type BlendStep,
} from "@phonex/shared/phonics";

import {
  debugForActivity,
  getActivityById,
  getOrCreateCurrentActivity,
  serializeActivity,
  serializeActivityResponse,
} from "./activities.js";
import { prewarmAudioAssetsForWordPlan } from "./audio.js";
import { endPracticeSession, serializeSession } from "./practice.js";
import { sessionEventHub } from "./sessionEvents.js";
import {
  completeToolEvent,
  failToolEvent,
  startToolEvent,
} from "./toolEvents.js";

const GetNextActivityArgsSchema = z.object({
  reason: z.string().trim().min(1).max(80).optional(),
});

const ShowActivityArgsSchema = z.object({
  activityId: z.string().trim().min(1).optional(),
});

const PlayPhonicsAssetArgsSchema = z
  .object({
    activityId: z.string().trim().min(1).optional(),
    stepId: z.string().trim().min(1).optional(),
    label: z.string().trim().min(1).optional(),
  })
  .refine((value) => Boolean(value.stepId) || Boolean(value.label), {
    message: "Provide stepId or label.",
  });

const SaveSessionEventArgsSchema = z.object({
  kind: z.string().trim().min(1).max(80).optional(),
  note: z.string().trim().min(1).max(500).optional(),
});

const EndSessionArgsSchema = z.object({
  reason: z.string().trim().min(1).max(200).optional(),
});

type DispatchInput = {
  argumentsText: string;
  providerCallId: string;
  realtimeCallId: string | null;
  sessionId: string;
  toolName: string;
};

type ToolResult = {
  activity?: Activity;
  agentInstruction: string;
  debug?: Record<string, unknown>;
  ok: boolean;
  uiPatch?: UiPatch;
};

export async function dispatchRealtimeTool(input: DispatchInput): Promise<ToolResult> {
  const argumentsJson = parseArguments(input.argumentsText);
  const started = await startToolEvent({
    argumentsJson,
    providerCallId: input.providerCallId,
    realtimeCallId: input.realtimeCallId,
    sessionId: input.sessionId,
    toolName: input.toolName,
  });

  try {
    const result = await executeTool(input, argumentsJson);
    const completed = await completeToolEvent({
      id: started.id,
      resultJson: result,
    });

    publishToolDebugEvent(input.sessionId, `Tool ${input.toolName} succeeded.`);
    publishPatch(result.uiPatch);
    publishToolDebugEvent(input.sessionId, `Tool ${completed.toolName} ${completed.status}.`);

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool execution failed.";
    const result: ToolResult = {
      ok: false,
      agentInstruction: "Briefly say that the app hit a tool issue and ask the tester to try again.",
      debug: {
        error: message,
        toolName: input.toolName,
      },
    };
    const failed = await failToolEvent({
      id: started.id,
      errorMessage: message,
      resultJson: result,
    });

    publishToolDebugEvent(input.sessionId, `Tool ${failed.toolName} ${failed.status}: ${message}`);
    return result;
  }
}

async function executeTool(
  input: DispatchInput,
  argumentsJson: unknown,
): Promise<ToolResult> {
  if (input.toolName === "get_next_activity") {
    const args = GetNextActivityArgsSchema.parse(argumentsJson);
    const response = await serializeActivityResponse(
      await getOrCreateCurrentActivity(input.sessionId),
    );
    const patch = showActivityPatch({
      activity: response.activity,
      debug: response.debug,
      cue: `Let's practice ${response.activity.wordPlan.displayWord}.`,
      sessionId: input.sessionId,
    });

    return {
      ok: true,
      activity: response.activity,
      uiPatch: patch,
      agentInstruction: `Say: "Let's practice ${response.activity.wordPlan.displayWord}."`,
      debug: {
        reason: args.reason ?? null,
        sequenceIndex: response.activity.sequenceIndex,
      },
    };
  }

  if (input.toolName === "show_activity") {
    const args = ShowActivityArgsSchema.parse(argumentsJson);
    const response = await activityResponseForTool(input.sessionId, args.activityId);
    const patch = showActivityPatch({
      activity: response.activity,
      debug: response.debug,
      cue: `Let's practice ${response.activity.wordPlan.displayWord}.`,
      sessionId: input.sessionId,
    });

    return {
      ok: true,
      activity: response.activity,
      uiPatch: patch,
      agentInstruction: "Briefly invite the tester to use Listen or the slider.",
      debug: {
        activityId: response.activity.id,
      },
    };
  }

  if (input.toolName === "play_phonics_asset") {
    const args = PlayPhonicsAssetArgsSchema.parse(argumentsJson);
    const response = await activityResponseForTool(input.sessionId, args.activityId);
    const step = findStep(response.activity.wordPlan.blendSteps, args);
    const prewarm = await prewarmAudioAssetsForWordPlan(response.activity.wordPlan);
    const asset = prewarm.assets.find((candidate) => candidate.stepId === step.id);

    if (!asset) {
      throw new Error(`No audio asset available for step ${step.id}.`);
    }

    const patch: UiPatch = {
      kind: "play_audio_and_highlight",
      sessionId: input.sessionId,
      activityId: response.activity.id,
      stepId: step.id,
      label: step.label,
      graphemeIds: step.graphemeIds,
      asset,
      cue: `Listen: ${step.label}`,
    };

    return {
      ok: true,
      activity: response.activity,
      uiPatch: patch,
      agentInstruction: "Wait briefly while the app plays the sound, then ask for the tester's turn.",
      debug: {
        assetId: asset.id,
        stepId: step.id,
      },
    };
  }

  if (input.toolName === "save_session_event") {
    const args = SaveSessionEventArgsSchema.parse(argumentsJson);
    return {
      ok: true,
      agentInstruction: "Continue with one short practice prompt.",
      debug: {
        kind: args.kind ?? "note",
        note: args.note ?? null,
      },
    };
  }

  if (input.toolName === "end_session") {
    const args = EndSessionArgsSchema.parse(argumentsJson);
    const endInput: { reason?: string; sessionId: string } = {
      sessionId: input.sessionId,
    };
    if (args.reason) endInput.reason = args.reason;

    const session = await endPracticeSession(endInput);
    const patch: UiPatch = {
      kind: "session_ended",
      sessionId: input.sessionId,
      session: serializeSession(session),
      cue: "Practice session ended.",
    };

    return {
      ok: true,
      uiPatch: patch,
      agentInstruction: "Say one short goodbye.",
      debug: {
        reason: args.reason ?? null,
      },
    };
  }

  throw new Error(`Unknown realtime tool: ${input.toolName}`);
}

async function activityResponseForTool(sessionId: string, activityId?: string) {
  if (!activityId) {
    return serializeActivityResponse(await getOrCreateCurrentActivity(sessionId));
  }

  const activityRow = await getActivityById(activityId);
  if (!activityRow) {
    throw new Error(`Activity not found: ${activityId}`);
  }
  if (activityRow.sessionId !== sessionId) {
    throw new Error(`Activity does not belong to session: ${activityId}`);
  }

  const activity = await serializeActivity(activityRow);
  const debug: ActivityDebug = debugForActivity(activity);

  return { activity, debug };
}

function findStep(
  steps: BlendStep[],
  input: { label?: string | undefined; stepId?: string | undefined },
): BlendStep {
  const step =
    (input.stepId ? steps.find((candidate) => candidate.id === input.stepId) : undefined) ??
    (input.label
      ? steps.find((candidate) => candidate.label.toLowerCase() === input.label?.toLowerCase())
      : undefined);

  if (!step) {
    throw new Error(`No blend step found for ${input.stepId ?? input.label ?? "request"}.`);
  }

  return step;
}

function parseArguments(raw: string): unknown {
  if (!raw.trim()) return {};

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error("Tool arguments were not valid JSON.");
  }
}

function showActivityPatch(input: {
  activity: Activity;
  cue: string;
  debug: ActivityDebug;
  sessionId: string;
}): UiPatch {
  WordPlanSchema.parse(input.activity.wordPlan);
  return {
    kind: "show_activity",
    sessionId: input.sessionId,
    activity: input.activity,
    debug: input.debug,
    cue: input.cue,
  };
}

function publishPatch(patch: UiPatch | undefined): void {
  if (!patch) return;
  sessionEventHub.publishPatch(patch);
}

function publishToolDebugEvent(sessionId: string, message: string): void {
  sessionEventHub.publishPatch({
    kind: "debug_event",
    sessionId,
    message,
    severity: "info",
  });
}
