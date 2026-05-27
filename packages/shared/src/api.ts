import { z } from "zod";

import { ActivityDebugSchema, ActivitySchema, AudioAssetKindSchema, AudioAssetRefSchema } from "./phonics.js";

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
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  summaryJson: z.unknown().nullable(),
});

export type PracticeSession = z.infer<typeof PracticeSessionSchema>;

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

export const RealtimeCallResponseSchema = z.object({
  sessionId: z.string(),
  callId: z.string().nullable(),
  sdp: z.string().min(1),
  model: z.string().min(1),
  voice: z.string().min(1),
  createdAt: z.string(),
});

export type RealtimeCallResponse = z.infer<typeof RealtimeCallResponseSchema>;

export const ErrorResponseSchema = z.object({
  error: z.string(),
  detail: z.string().optional(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
