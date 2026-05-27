import { z } from "zod";

import { ActivityDebugSchema, ActivitySchema } from "./phonics.js";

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

export const ErrorResponseSchema = z.object({
  error: z.string(),
  detail: z.string().optional(),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
