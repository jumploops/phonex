import { z } from "zod";

import type {
  PracticeNextExpectedAction,
  RealtimeToolResultEnvelope,
  UiPatch,
} from "@phonex/shared/api";
import {
  WordPlanSchema,
  type Activity,
  type ActivityDebug,
  type BlendStep,
} from "@phonex/shared/phonics";

import {
  advanceToNextActivity,
  getOrCreateCurrentActivity,
  serializeActivityResponse,
} from "./activities.js";
import { prewarmAudioAssetsForWordPlan } from "./audio.js";
import {
  recordPrototypeAttemptEvidence,
  setConductorPhase,
  type PrototypeAttemptEvidence,
} from "./conductorState.js";
import { endPracticeSession, serializeSession } from "./practice.js";
import { getPracticeStateSnapshot } from "./practiceState.js";
import { sessionEventHub } from "./sessionEvents.js";
import {
  completeToolEvent,
  failToolEvent,
  startToolEvent,
} from "./toolEvents.js";

const ToolStateArgsShape = {
  stateRevision: z.number().int().nonnegative().optional(),
};

const GetCurrentActivityArgsSchema = z.object({
  ...ToolStateArgsShape,
  reason: z.string().trim().min(1).max(80).optional(),
});

const ModelCurrentActivityArgsSchema = z.object({
  ...ToolStateArgsShape,
  reason: z.string().trim().min(1).max(80).optional(),
});

const PlayCurrentStepArgsSchema = z
  .object({
    ...ToolStateArgsShape,
    stepId: z.string().trim().min(1).optional(),
    label: z.string().trim().min(1).optional(),
  })
  .refine((value) => Boolean(value.stepId) || Boolean(value.label), {
    message: "Provide stepId or label.",
  });

const RecordAttemptNoteArgsSchema = z.object({
  ...ToolStateArgsShape,
  outcome: z.string().trim().min(1).max(80).optional(),
  note: z.string().trim().min(1).max(500).optional(),
});

const RequestHintArgsSchema = z.object({
  ...ToolStateArgsShape,
  reason: z.string().trim().min(1).max(200).optional(),
});

const WaitForStudentArgsSchema = z.object({
  ...ToolStateArgsShape,
  reason: z.string().trim().min(1).max(200).optional(),
});

const WaitForUserArgsSchema = z.object({
  ...ToolStateArgsShape,
  reason: z.string().trim().min(1).max(200).optional(),
});

const AdvanceAfterSuccessArgsSchema = z.object({
  ...ToolStateArgsShape,
  expected: z.string().trim().min(1).max(120),
  heard: z.string().trim().min(1).max(120),
  confidenceLabel: z.enum(["clear", "partial", "unclear"]),
  matchedExpected: z.boolean(),
  repeatNumber: z.number().int().positive(),
  reason: z.string().trim().min(1).max(240).optional(),
});

const EndSessionArgsSchema = z.object({
  ...ToolStateArgsShape,
  reason: z.string().trim().min(1).max(200).optional(),
});

type DispatchInput = {
  argumentsText: string;
  publishUiPatches?: boolean | undefined;
  providerCallId: string;
  realtimeCallId: string | null;
  sessionId: string;
  toolName: string;
};

export type RealtimeToolDispatchResult = RealtimeToolResultEnvelope & {
  createFollowupResponse: boolean;
};

type ToolArgsWithRevision = {
  stateRevision?: number | undefined;
};

type CurrentActivityContext = {
  activity: Activity;
  currentState: RealtimeToolDispatchResult["currentState"];
  debug: ActivityDebug;
  sessionRevision: number;
};

export async function dispatchRealtimeTool(
  input: DispatchInput,
): Promise<RealtimeToolDispatchResult> {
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

    if (input.publishUiPatches ?? true) {
      for (const patch of result.uiPatches) {
        publishPatch(patch);
      }
    }
    publishToolDebugEvent(
      input.sessionId,
      `Tool ${completed.toolName} ${completed.status}.`,
      result.stateRevision,
    );

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool execution failed.";
    const result = await failedToolResult(input.sessionId, input.toolName, message);
    const failed = await failToolEvent({
      id: started.id,
      errorMessage: message,
      resultJson: result,
    });

    publishToolDebugEvent(
      input.sessionId,
      `Tool ${failed.toolName} ${failed.status}: ${message}`,
      result.stateRevision,
      "error",
    );
    return result;
  }
}

async function executeTool(
  input: DispatchInput,
  argumentsJson: unknown,
): Promise<RealtimeToolDispatchResult> {
  if (input.toolName === "get_current_activity") {
    const args = GetCurrentActivityArgsSchema.parse(argumentsJson);
    const context = await currentActivityContext(
      input.sessionId,
      "model_current_activity",
      "syncing",
    );
    const staleRequest = isStaleRevision(args, context.currentState.stateRevision);
    const patch = showActivityPatch({
      activity: context.activity,
      debug: context.debug,
      cue: `Let's practice ${context.activity.wordPlan.displayWord}.`,
      sessionId: input.sessionId,
      stateRevision: context.currentState.stateRevision,
    });

    return envelope({
      currentState: context.currentState,
      coachDirective:
        "Use this current activity as authoritative. If a spokenPrompt is present, say it exactly only when the sideband follow-up asks you to speak. Primary modeling is conductor-owned.",
      debug: {
        reason: args.reason ?? null,
        requestedStateRevision: args.stateRevision ?? null,
        resolvedActivityId: context.activity.id,
        resolvedWord: context.activity.wordPlan.displayWord,
        learnerPrompt: context.currentState.learnerTarget?.learnerPrompt ?? null,
      },
      spokenPrompt:
        args.reason === "session_start"
          ? startupSpokenPrompt(context.activity)
          : null,
      staleRequest,
      uiPatches: [patch],
    });
  }

  if (input.toolName === "model_current_activity") {
    const args = ModelCurrentActivityArgsSchema.parse(argumentsJson);
    const context = await currentActivityContext(input.sessionId, "invite_attempt", "modeling");
    if (isStaleRevision(args, context.currentState.stateRevision)) {
      return staleToolResult(context.currentState, args);
    }

    const patch = await blendSequencePatch({
      activity: context.activity,
      sessionId: input.sessionId,
      stateRevision: context.currentState.stateRevision,
    });
    const showPatch = showActivityPatch({
      activity: context.activity,
      debug: context.debug,
      cue: `Let's practice ${context.activity.wordPlan.displayWord}.`,
      sessionId: input.sessionId,
      stateRevision: context.currentState.stateRevision,
    });

    return envelope({
      currentState: context.currentState,
      coachDirective:
        "The app is playing the current sequence. Do not speak over the app audio. Wait for the app-audio completion handoff before inviting the learner.",
      createFollowupResponse: false,
      debug: {
        audioAssetsReady: context.currentState.audioReadiness.assetsReady,
        reason: args.reason ?? null,
        resolvedActivityId: context.activity.id,
        resolvedWord: context.activity.wordPlan.displayWord,
        learnerPrompt: context.currentState.learnerTarget?.learnerPrompt ?? null,
        stepCount: patch.steps.length,
      },
      spokenPrompt: null,
      staleRequest: false,
      uiPatches: [showPatch, patch],
    });
  }

  if (input.toolName === "play_current_step") {
    const args = PlayCurrentStepArgsSchema.parse(argumentsJson);
    const context = await currentActivityContext(input.sessionId, "invite_attempt", "modeling");
    if (isStaleRevision(args, context.currentState.stateRevision)) {
      return staleToolResult(context.currentState, args);
    }

    const step = findStep(context.activity.wordPlan.blendSteps, args);
    const prewarm = await prewarmAudioAssetsForWordPlan(context.activity.wordPlan);
    const asset = prewarm.assets.find((candidate) => candidate.stepId === step.id);

    if (!asset) {
      throw new Error(`No audio asset available for step ${step.id}.`);
    }

    const patch: UiPatch = {
      kind: "play_audio_and_highlight",
      sessionId: input.sessionId,
      stateRevision: context.currentState.stateRevision,
      activityId: context.activity.id,
      stepId: step.id,
      label: step.label,
      graphemeIds: step.graphemeIds,
      asset,
      cue: `Listen: ${step.label}`,
    };

    return envelope({
      currentState: context.currentState,
      coachDirective:
        "The app is playing one current step. Do not speak over the app audio; wait for app-audio completion before inviting the learner.",
      createFollowupResponse: false,
      debug: {
        assetId: asset.id,
        requestedLabel: args.label ?? null,
        requestedStepId: args.stepId ?? null,
        resolvedActivityId: context.activity.id,
        stepId: step.id,
      },
      spokenPrompt: null,
      staleRequest: false,
      uiPatches: [patch],
    });
  }

  if (input.toolName === "record_attempt_note") {
    const args = RecordAttemptNoteArgsSchema.parse(argumentsJson);
    const currentState = await getPracticeStateSnapshot({
      sessionId: input.sessionId,
      nextExpectedAction: "wait_for_user",
    });

    return envelope({
      currentState,
      coachDirective: "Continue with one short practice prompt based on the current state.",
      debug: {
        note: args.note ?? null,
        outcome: args.outcome ?? "note",
        requestedStateRevision: args.stateRevision ?? null,
      },
      spokenPrompt: null,
      staleRequest: isStaleRevision(args, currentState.stateRevision),
      uiPatches: [],
    });
  }

  if (input.toolName === "request_hint") {
    const args = RequestHintArgsSchema.parse(argumentsJson);
    const context = await currentActivityContext(input.sessionId, "advance_after_success", "feedback");
    if (isStaleRevision(args, context.currentState.stateRevision)) {
      return staleToolResult(context.currentState, args);
    }

    const step = context.activity.wordPlan.blendSteps[0];
    const patch: UiPatch = {
      kind: "highlight",
      sessionId: input.sessionId,
      stateRevision: context.currentState.stateRevision,
      activityId: context.activity.id,
      stepId: step?.id ?? null,
      label: step?.label ?? context.activity.wordPlan.displayWord,
      graphemeIds: step?.graphemeIds ?? [],
      durationMs: 1200,
      cue: "Try the first sound.",
    };

    return envelope({
      currentState: context.currentState,
      coachDirective:
        "Give one brief hint for the current item, then wait for the learner or tester to respond.",
      debug: {
        reason: args.reason ?? null,
        resolvedActivityId: context.activity.id,
        stepId: step?.id ?? null,
      },
      spokenPrompt: "Try the first sound.",
      staleRequest: false,
      uiPatches: [patch],
    });
  }

  if (input.toolName === "wait_for_student") {
    const args = WaitForStudentArgsSchema.parse(argumentsJson);
    const activity = await getOrCreateCurrentActivity(input.sessionId);
    setConductorPhase({
      activityId: activity.activity.id,
      phase: "awaiting_attempt",
      sessionId: input.sessionId,
    });
    const currentState = await getPracticeStateSnapshot({
      sessionId: input.sessionId,
      nextExpectedAction: "advance_after_success",
    });

    return envelope({
      currentState,
      coachDirective: "Do not speak now. Wait for the learner or tester to respond.",
      createFollowupResponse: false,
      debug: {
        reason: args.reason ?? null,
        requestedStateRevision: args.stateRevision ?? null,
      },
      spokenPrompt: null,
      staleRequest: isStaleRevision(args, currentState.stateRevision),
      uiPatches: [],
    });
  }

  if (input.toolName === "wait_for_user") {
    const args = WaitForUserArgsSchema.parse(argumentsJson);
    const currentState = await getPracticeStateSnapshot({
      sessionId: input.sessionId,
      nextExpectedAction: "wait_for_user",
    });

    return envelope({
      currentState,
      coachDirective:
        "No learner-facing response is needed. Stay quiet and keep listening for addressed learner speech or conductor handoff.",
      createFollowupResponse: false,
      debug: {
        reason: args.reason ?? null,
        requestedStateRevision: args.stateRevision ?? null,
      },
      spokenPrompt: null,
      staleRequest: isStaleRevision(args, currentState.stateRevision),
      uiPatches: [],
    });
  }

  if (input.toolName === "advance_after_success") {
    const args = AdvanceAfterSuccessArgsSchema.parse(argumentsJson);
    const beforeState = await getPracticeStateSnapshot({
      sessionId: input.sessionId,
      nextExpectedAction: "advance_after_success",
    });
    if (isStaleRevision(args, beforeState.stateRevision)) {
      return staleToolResult(beforeState, args);
    }
    if (!beforeState.currentActivity || !beforeState.learnerTarget) {
      return envelope({
        currentState: beforeState,
        coachDirective:
          "No current learner target is available. Refresh current activity before continuing.",
        debug: {
          reason: args.reason ?? null,
        },
        spokenPrompt: "Let's try this one again.",
        staleRequest: false,
        uiPatches: [],
      });
    }

    const attemptEvidence: PrototypeAttemptEvidence = {
      expected: args.expected,
      heard: args.heard,
      confidenceLabel: args.confidenceLabel,
      matchedExpected: args.matchedExpected,
      repeatNumber: args.repeatNumber,
    };
    const attemptResult = recordPrototypeAttemptEvidence({
      activityId: beforeState.currentActivity.id,
      evidence: attemptEvidence,
      sessionId: input.sessionId,
      target: beforeState.learnerTarget,
    });

    if (!attemptResult.shouldAdvance) {
      const currentState = await getPracticeStateSnapshot({
        sessionId: input.sessionId,
        nextExpectedAction: "advance_after_success",
      });

      return envelope({
        currentState,
        coachDirective:
          "Do not advance yet. Use the spokenPrompt to ask for another clear repeat of the current target.",
        debug: {
          advancement: "blocked_repeat_policy",
          completedRepeats: attemptResult.completedRepeats,
          confidenceLabel: args.confidenceLabel,
          expected: args.expected,
          heard: args.heard,
          matchedExpected: args.matchedExpected,
          outcome: attemptResult.outcome,
          reason: args.reason ?? null,
          repeatNumber: args.repeatNumber,
          repeatTarget: attemptResult.repeatTarget,
          resolvedActivityId: beforeState.currentActivity.id,
          resolvedWord: beforeState.currentActivity.word,
        },
        spokenPrompt: attemptResult.spokenPrompt,
        staleRequest: false,
        uiPatches: [],
      });
    }

    const response = await serializeActivityResponse(
      await advanceToNextActivity(input.sessionId),
    );
    const currentState = await getPracticeStateSnapshot({
      sessionId: input.sessionId,
      nextExpectedAction: "model_current_activity",
    });

    return envelope({
      currentState,
      coachDirective:
        "This was prototype model-judged progression after repeat evidence. Briefly acknowledge the try; sideband conductor will model the new current activity after tutor speech.",
      debug: {
        advancement: "prototype_model_judged",
        completedRepeats: attemptResult.completedRepeats,
        confidenceLabel: args.confidenceLabel,
        expected: args.expected,
        heard: args.heard,
        matchedExpected: args.matchedExpected,
        previousStateRevision: beforeState.stateRevision,
        reason: args.reason ?? null,
        repeatNumber: args.repeatNumber,
        repeatTarget: attemptResult.repeatTarget,
        resolvedActivityId: response.activity.id,
        resolvedWord: response.activity.wordPlan.displayWord,
      },
      spokenPrompt: attemptResult.spokenPrompt,
      staleRequest: false,
      uiPatches: [],
    });
  }

  if (input.toolName === "end_session") {
    const args = EndSessionArgsSchema.parse(argumentsJson);
    const endInput: { reason?: string; sessionId: string } = {
      sessionId: input.sessionId,
    };
    if (args.reason) endInput.reason = args.reason;

    const session = await endPracticeSession(endInput);
    const currentState = await getPracticeStateSnapshot({
      sessionId: input.sessionId,
      nextExpectedAction: "end_session",
    });
    const patch: UiPatch = {
      kind: "session_ended",
      sessionId: input.sessionId,
      stateRevision: session.stateRevision,
      session: serializeSession(session),
      cue: "Practice session ended.",
    };

    return envelope({
      currentState,
      coachDirective: "Say one short goodbye.",
      debug: {
        reason: args.reason ?? null,
      },
      spokenPrompt: "All done.",
      staleRequest: false,
      uiPatches: [patch],
    });
  }

  throw new Error(`Unknown realtime tool: ${input.toolName}`);
}

async function currentActivityContext(
  sessionId: string,
  nextExpectedAction: PracticeNextExpectedAction,
  conductorPhase?: RealtimeToolDispatchResult["currentState"]["conductorPhase"],
): Promise<CurrentActivityContext> {
  const response = await serializeActivityResponse(await getOrCreateCurrentActivity(sessionId));
  if (conductorPhase) {
    setConductorPhase({
      activityId: response.activity.id,
      phase: conductorPhase,
      sessionId,
    });
  }
  const currentState = await getPracticeStateSnapshot({
    sessionId,
    nextExpectedAction,
  });

  return {
    activity: response.activity,
    currentState,
    debug: response.debug,
    sessionRevision: response.session.stateRevision,
  };
}

function envelope(input: {
  coachDirective: string;
  createFollowupResponse?: boolean;
  currentState: RealtimeToolDispatchResult["currentState"];
  debug?: Record<string, unknown>;
  ok?: boolean;
  spokenPrompt?: string | null;
  staleRequest: boolean;
  uiPatches: UiPatch[];
}): RealtimeToolDispatchResult {
  return {
    ok: input.ok ?? true,
    stateRevision: input.currentState.stateRevision,
    currentState: input.currentState,
    uiPatches: input.uiPatches,
    coachDirective: input.coachDirective,
    spokenPrompt: input.spokenPrompt ?? null,
    staleRequest: input.staleRequest,
    ...(input.debug ? { debug: input.debug } : {}),
    createFollowupResponse: input.createFollowupResponse ?? true,
  };
}

function staleToolResult(
  currentState: RealtimeToolDispatchResult["currentState"],
  args: ToolArgsWithRevision,
): RealtimeToolDispatchResult {
  return envelope({
    currentState,
    coachDirective:
      "The request used stale state. Refresh from currentState and continue with current-state tools only.",
    debug: {
      requestedStateRevision: args.stateRevision ?? null,
      resolvedStateRevision: currentState.stateRevision,
      resolvedActivityId: currentState.currentActivity?.id ?? null,
      resolvedWord: currentState.currentActivity?.word ?? null,
    },
    ok: true,
    spokenPrompt: null,
    staleRequest: true,
    uiPatches: [],
  });
}

async function failedToolResult(
  sessionId: string,
  toolName: string,
  message: string,
): Promise<RealtimeToolDispatchResult> {
  const currentState = await getPracticeStateSnapshot({
    sessionId,
    nextExpectedAction: "get_current_activity",
  });

  return envelope({
    currentState,
    coachDirective:
      "A backend tool failed. Briefly ask the tester to try again from the current item.",
    debug: {
      error: message,
      toolName,
    },
    ok: false,
    spokenPrompt: "The app hit a tool issue. Let's try again.",
    staleRequest: false,
    uiPatches: [],
  });
}

function isStaleRevision(
  args: ToolArgsWithRevision,
  resolvedStateRevision: number,
): boolean {
  return typeof args.stateRevision === "number" && args.stateRevision !== resolvedStateRevision;
}

async function blendSequencePatch(input: {
  activity: Activity;
  sessionId: string;
  stateRevision: number;
}): Promise<Extract<UiPatch, { kind: "play_blend_sequence" }>> {
  const prewarm = await prewarmAudioAssetsForWordPlan(input.activity.wordPlan);
  const steps = input.activity.wordPlan.blendSteps.map((step) => {
    const asset = prewarm.assets.find((candidate) => candidate.stepId === step.id);

    if (!asset) {
      throw new Error(`No audio asset available for step ${step.id}.`);
    }

    return {
      stepId: step.id,
      label: step.label,
      graphemeIds: step.graphemeIds,
      asset,
    };
  });

  return {
    kind: "play_blend_sequence",
    sessionId: input.sessionId,
    stateRevision: input.stateRevision,
    activityId: input.activity.id,
    steps,
    cue: `Watch and listen: ${input.activity.wordPlan.displayWord}`,
  };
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
  stateRevision: number;
}): UiPatch {
  WordPlanSchema.parse(input.activity.wordPlan);
  return {
    kind: "show_activity",
    sessionId: input.sessionId,
    stateRevision: input.stateRevision,
    activity: input.activity,
    debug: input.debug,
    cue: input.cue,
  };
}

function startupSpokenPrompt(activity: Activity): string {
  return [
    "I'm Phonex, your reading buddy. Let's track your progress.",
    `Great, we're on ${currentItemPhrase(activity)}, let's play the practice sound.`,
  ].join(" ");
}

function currentItemPhrase(activity: Activity): string {
  if (activity.wordPlan.level === "letter_sound") {
    const letter = activity.wordPlan.graphemes[0]?.displayLabel ?? activity.wordPlan.displayWord;
    return `the letter ${letter}`;
  }

  if (activity.wordPlan.level === "vc") {
    return "this sound";
  }

  return "this word";
}

function publishPatch(patch: UiPatch): void {
  sessionEventHub.publishPatch(patch);
}

function publishToolDebugEvent(
  sessionId: string,
  message: string,
  stateRevision?: number,
  severity: "info" | "warning" | "error" = "info",
): void {
  sessionEventHub.publishPatch({
    kind: "debug_event",
    sessionId,
    ...(typeof stateRevision === "number" ? { stateRevision } : {}),
    message,
    severity,
  });
}
