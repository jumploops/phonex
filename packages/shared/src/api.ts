import { z } from "zod";

import {
  ActivityDebugSchema,
  ActivityPhaseSchema,
  ActivitySchema,
  ActivityStatusSchema,
  AudioAssetKindSchema,
  AudioAssetRefSchema,
} from "./phonics.js";

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  database: z.enum(["connected", "error"]),
  service: z.literal("phonex-server"),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const ProfileSchema = z.object({
  id: z.string(),
  label: z.string(),
  createdAt: z.string(),
});

export type Profile = z.infer<typeof ProfileSchema>;

export const PracticeSessionSchema = z.object({
  id: z.string(),
  profileId: z.string(),
  status: z.string(),
  mode: z.string(),
  realtimeCallId: z.string().nullable(),
  stateRevision: z.number().int().nonnegative(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  summaryJson: z.unknown().nullable(),
});

export type PracticeSession = z.infer<typeof PracticeSessionSchema>;

export const PracticeNextExpectedActionSchema = z.enum([
  "get_current_activity",
  "model_current_activity",
  "play_current_step",
  "invite_attempt",
  "record_attempt_note",
  "request_hint",
  "advance_after_success",
  "wait_for_student",
  "wait_for_user",
  "end_session",
]);

export type PracticeNextExpectedAction = z.infer<
  typeof PracticeNextExpectedActionSchema
>;

export const PracticeConductorPhaseSchema = z.enum([
  "idle",
  "syncing",
  "modeling",
  "app_audio_playing",
  "awaiting_attempt",
  "evaluating",
  "feedback",
  "advancing",
]);

export type PracticeConductorPhase = z.infer<typeof PracticeConductorPhaseSchema>;

export const PracticeLearnerTargetSchema = z.object({
  kind: z.enum(["phoneme", "blend", "word"]),
  display: z.string().min(1),
  expectedAttemptCue: z.string().min(1),
  learnerPrompt: z.string().min(1),
  repeatTarget: z.number().int().positive(),
  completedRepeats: z.number().int().nonnegative(),
});

export type PracticeLearnerTarget = z.infer<typeof PracticeLearnerTargetSchema>;

export const PracticeAudioReadinessSchema = z.object({
  assetsReady: z.boolean(),
  readyCount: z.number().int().nonnegative(),
  requiredCount: z.number().int().nonnegative(),
  appAudioState: z.enum(["idle", "playing", "completed", "failed"]),
  lastEventId: z.string().nullable(),
  lastEventAt: z.string().nullable(),
  lastError: z.string().nullable(),
});

export type PracticeAudioReadiness = z.infer<typeof PracticeAudioReadinessSchema>;

export const PracticeStateCurrentActivitySchema = z.object({
  id: z.string(),
  sequenceIndex: z.number().int().nonnegative(),
  status: ActivityStatusSchema,
  phase: ActivityPhaseSchema,
  word: z.string().min(1),
  activeStepId: z.string().nullable(),
  activeStepLabel: z.string().nullable(),
  hintLevel: z.number().int().nonnegative(),
});

export type PracticeStateCurrentActivity = z.infer<
  typeof PracticeStateCurrentActivitySchema
>;

export const PracticeStateHistoryItemSchema = z.object({
  activityId: z.string(),
  sequenceIndex: z.number().int().nonnegative(),
  status: ActivityStatusSchema,
  phase: ActivityPhaseSchema,
  word: z.string().min(1),
  completedAt: z.string().nullable(),
});

export type PracticeStateHistoryItem = z.infer<
  typeof PracticeStateHistoryItemSchema
>;

export const PracticeStateSnapshotSchema = z.object({
  sessionId: z.string(),
  stateRevision: z.number().int().nonnegative(),
  currentActivity: PracticeStateCurrentActivitySchema.nullable(),
  conductorPhase: PracticeConductorPhaseSchema,
  learnerTarget: PracticeLearnerTargetSchema.nullable(),
  audioReadiness: PracticeAudioReadinessSchema,
  recentHistory: z.array(PracticeStateHistoryItemSchema),
  nextExpectedAction: PracticeNextExpectedActionSchema,
});

export type PracticeStateSnapshot = z.infer<typeof PracticeStateSnapshotSchema>;

export const CreateDevProfileRequestSchema = z
  .object({
    label: z.string().trim().min(1).max(80).optional(),
  })
  .optional();

export type CreateDevProfileRequest = z.infer<
  typeof CreateDevProfileRequestSchema
>;

export const CreateDevProfileResponseSchema = z.object({
  profile: ProfileSchema,
});

export type CreateDevProfileResponse = z.infer<
  typeof CreateDevProfileResponseSchema
>;

export const CreateSessionRequestSchema = z
  .object({
    profileId: z.string().optional(),
    mode: z.string().trim().min(1).max(80).default("guided_practice"),
  })
  .optional();

export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;

export const SessionResponseSchema = z.object({
  session: PracticeSessionSchema,
});

export type SessionResponse = z.infer<typeof SessionResponseSchema>;

export const ActivityResponseSchema = z.object({
  session: PracticeSessionSchema,
  activity: ActivitySchema,
  debug: ActivityDebugSchema,
});

export type ActivityResponse = z.infer<typeof ActivityResponseSchema>;

export const PrewarmAudioAssetsRequestSchema = z
  .object({
    activityId: z.string().trim().min(1).optional(),
    word: z.string().trim().min(1).optional(),
  })
  .refine((value) => Boolean(value.activityId) !== Boolean(value.word), {
    message: "Provide exactly one of activityId or word.",
  });

export type PrewarmAudioAssetsRequest = z.infer<
  typeof PrewarmAudioAssetsRequestSchema
>;

export const AudioPrewarmStatusSchema = z.enum(["hit", "generated", "regenerated"]);

export type AudioPrewarmStatus = z.infer<typeof AudioPrewarmStatusSchema>;

export const AudioPrewarmResultSchema = z.object({
  stepId: z.string().nullable(),
  label: z.string().min(1),
  kind: AudioAssetKindSchema,
  status: AudioPrewarmStatusSchema,
  asset: AudioAssetRefSchema,
});

export type AudioPrewarmResult = z.infer<typeof AudioPrewarmResultSchema>;

export const AudioPrewarmDebugSchema = z.object({
  cacheHits: z.number().int().nonnegative(),
  generated: z.number().int().nonnegative(),
  regenerated: z.number().int().nonnegative(),
  providerModel: z.string().min(1),
  voice: z.string().min(1),
});

export type AudioPrewarmDebug = z.infer<typeof AudioPrewarmDebugSchema>;

export const PrewarmAudioAssetsResponseSchema = z.object({
  assets: z.array(AudioAssetRefSchema),
  results: z.array(AudioPrewarmResultSchema),
  debug: AudioPrewarmDebugSchema,
});

export type PrewarmAudioAssetsResponse = z.infer<
  typeof PrewarmAudioAssetsResponseSchema
>;

export const SessionAppAudioEventRequestSchema = z.object({
  activityId: z.string().trim().min(1),
  stateRevision: z.number().int().nonnegative().optional(),
  sequenceId: z.string().trim().min(1),
  event: z.enum(["started", "completed", "failed"]),
  source: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(120).optional(),
  error: z.string().trim().min(1).max(240).optional(),
});

export type SessionAppAudioEventRequest = z.infer<
  typeof SessionAppAudioEventRequestSchema
>;

export const SessionAppAudioEventResponseSchema = z.object({
  ok: z.literal(true),
  currentState: PracticeStateSnapshotSchema,
});

export type SessionAppAudioEventResponse = z.infer<
  typeof SessionAppAudioEventResponseSchema
>;

export const RealtimeCallResponseSchema = z.object({
  sessionId: z.string(),
  callId: z.string().nullable(),
  sdp: z.string().min(1),
  model: z.string().min(1),
  voice: z.string().min(1),
  createdAt: z.string(),
});

export type RealtimeCallResponse = z.infer<typeof RealtimeCallResponseSchema>;

export const PracticeTurnStateSchema = z.enum([
  "idle",
  "coach_speaking",
  "app_audio_playing",
  "waiting_for_tap",
  "listening_for_attempt",
  "processing",
]);

export type PracticeTurnState = z.infer<typeof PracticeTurnStateSchema>;

const UiPatchAudioStepSchema = z.object({
  stepId: z.string(),
  label: z.string().min(1),
  graphemeIds: z.array(z.string()).min(1),
  asset: AudioAssetRefSchema,
});

const UiPatchBaseShape = {
  sessionId: z.string(),
  stateRevision: z.number().int().nonnegative().optional(),
};

export const UiPatchSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("show_activity"),
    ...UiPatchBaseShape,
    activity: ActivitySchema,
    debug: ActivityDebugSchema,
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("set_phase"),
    ...UiPatchBaseShape,
    activityId: z.string(),
    phase: ActivityPhaseSchema,
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("highlight"),
    ...UiPatchBaseShape,
    activityId: z.string(),
    stepId: z.string().nullable(),
    label: z.string().min(1).nullable(),
    graphemeIds: z.array(z.string()),
    durationMs: z.number().int().positive().optional(),
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("play_audio_and_highlight"),
    ...UiPatchBaseShape,
    activityId: z.string(),
    stepId: z.string(),
    label: z.string().min(1),
    graphemeIds: z.array(z.string()).min(1),
    asset: AudioAssetRefSchema,
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("play_blend_sequence"),
    ...UiPatchBaseShape,
    activityId: z.string(),
    steps: z.array(UiPatchAudioStepSchema).min(1),
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("set_turn_state"),
    ...UiPatchBaseShape,
    state: PracticeTurnStateSchema,
    source: z.string().min(1),
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("show_choices"),
    ...UiPatchBaseShape,
    choices: z.array(z.string().min(1)),
    cue: z.string().optional(),
  }),
  z.object({
    kind: z.literal("debug_event"),
    ...UiPatchBaseShape,
    message: z.string().min(1),
    severity: z.enum(["info", "warning", "error"]).default("info"),
  }),
  z.object({
    kind: z.literal("session_ended"),
    ...UiPatchBaseShape,
    session: PracticeSessionSchema,
    cue: z.string().optional(),
  }),
]);

export type UiPatch = z.infer<typeof UiPatchSchema>;

export const RealtimeToolResultEnvelopeSchema = z.object({
  ok: z.boolean(),
  stateRevision: z.number().int().nonnegative(),
  currentState: PracticeStateSnapshotSchema,
  uiPatches: z.array(UiPatchSchema),
  coachDirective: z.string().min(1),
  spokenPrompt: z.string().nullable(),
  staleRequest: z.boolean(),
  debug: z.record(z.unknown()).optional(),
});

export type RealtimeToolResultEnvelope = z.infer<
  typeof RealtimeToolResultEnvelopeSchema
>;

export const SessionEventSchema = z.object({
  type: z.literal("ui_patch"),
  patch: UiPatchSchema,
  createdAt: z.string(),
});

export type SessionEvent = z.infer<typeof SessionEventSchema>;

export const ToolEventStatusSchema = z.enum(["started", "succeeded", "failed"]);

export type ToolEventStatus = z.infer<typeof ToolEventStatusSchema>;

export const ToolEventSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  realtimeCallId: z.string().nullable(),
  providerCallId: z.string().nullable(),
  toolName: z.string(),
  status: ToolEventStatusSchema,
  argumentsJson: z.unknown(),
  resultJson: z.unknown().nullable(),
  errorMessage: z.string().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});

export type ToolEvent = z.infer<typeof ToolEventSchema>;

export const ToolEventsResponseSchema = z.object({
  events: z.array(ToolEventSchema),
});

export type ToolEventsResponse = z.infer<typeof ToolEventsResponseSchema>;

export const ErrorResponseSchema = z.object({
  error: z.string(),
  detail: z.string().optional(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
