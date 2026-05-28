import { z } from "zod";

export const PhonemeKeySchema = z.enum([
  "AE",
  "B",
  "D",
  "F",
  "H",
  "K",
  "M",
  "N",
  "P",
  "R",
  "S",
  "T",
]);

export type PhonemeKey = z.infer<typeof PhonemeKeySchema>;

export const WordLevelSchema = z.enum([
  "letter_sound",
  "vc",
  "cvc_short_a",
  "custom_explorer",
]);

export type WordLevel = z.infer<typeof WordLevelSchema>;

export const SoundTypeSchema = z.enum(["continuous", "stop", "vowel"]);

export type SoundType = z.infer<typeof SoundTypeSchema>;

export const AudioAssetKindSchema = z.enum([
  "phoneme_demo",
  "blend_demo",
  "word_demo",
  "coach_prompt",
  "success_prompt",
  "hint_prompt",
]);

export type AudioAssetKind = z.infer<typeof AudioAssetKindSchema>;

export const BlendStepAudioAssetKindSchema = z.enum([
  "phoneme_demo",
  "blend_demo",
  "word_demo",
]);

export type BlendStepAudioAssetKind = z.infer<
  typeof BlendStepAudioAssetKindSchema
>;

export const AudioAssetRefSchema = z.object({
  id: z.string(),
  stepId: z.string().nullable(),
  label: z.string().min(1),
  kind: AudioAssetKindSchema,
  url: z.string().min(1),
  cacheKey: z.string().min(1),
  model: z.string().min(1),
  voice: z.string().min(1),
  inputText: z.string().min(1),
  instructions: z.string().min(1),
  mimeType: z.string().min(1),
  durationMs: z.number().int().nonnegative().nullable(),
  createdAt: z.string(),
});

export type AudioAssetRef = z.infer<typeof AudioAssetRefSchema>;

export const RecommendedPlaybackSchema = z.enum(["tap", "stretch", "pop"]);

export type RecommendedPlayback = z.infer<typeof RecommendedPlaybackSchema>;

export const GraphemePlanSchema = z.object({
  id: z.string(),
  text: z.string().min(1),
  phonemeKey: PhonemeKeySchema,
  ipa: z.string().min(1),
  soundType: SoundTypeSchema,
  displayLabel: z.string().min(1),
});

export type GraphemePlan = z.infer<typeof GraphemePlanSchema>;

export const BlendStepSchema = z.object({
  id: z.string(),
  label: z.string().min(1),
  graphemeIds: z.array(z.string()).min(1),
  audioAssetKind: BlendStepAudioAssetKindSchema,
  recommendedPlayback: RecommendedPlaybackSchema,
});

export type BlendStep = z.infer<typeof BlendStepSchema>;

export const WordPlanSchema = z.object({
  word: z.string().min(1),
  normalized: z.string().min(1),
  displayWord: z.string().min(1),
  level: WordLevelSchema,
  decodable: z.boolean(),
  graphemes: z.array(GraphemePlanSchema).min(1),
  blendSteps: z.array(BlendStepSchema).min(1),
  teachingNotes: z.array(z.string()),
  requiredSkills: z.array(z.string()),
  introducedSkills: z.array(z.string()),
});

export type WordPlan = z.infer<typeof WordPlanSchema>;

export const ActivityTypeSchema = z.enum(["letter_sound", "blend_slider"]);

export type ActivityType = z.infer<typeof ActivityTypeSchema>;

export const ActivityStatusSchema = z.enum(["queued", "active", "completed", "skipped"]);

export type ActivityStatus = z.infer<typeof ActivityStatusSchema>;

export const ActivityPhaseSchema = z.enum([
  "intro",
  "listen",
  "blend",
  "try",
  "feedback",
]);

export type ActivityPhase = z.infer<typeof ActivityPhaseSchema>;

export const ActivitySchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  type: ActivityTypeSchema,
  status: ActivityStatusSchema,
  phase: ActivityPhaseSchema,
  sequenceIndex: z.number().int().nonnegative(),
  wordId: z.string(),
  wordPlan: WordPlanSchema,
  audioAssets: z.array(AudioAssetRefSchema).default([]),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});

export type Activity = z.infer<typeof ActivitySchema>;

export const ActivityNavigationDebugSchema = z.object({
  direction: z.enum(["current", "next", "previous"]),
  source: z.enum(["initial", "new", "history", "blocked"]),
  canGoPrevious: z.boolean(),
  canGoNext: z.boolean(),
  message: z.string().optional(),
});

export type ActivityNavigationDebug = z.infer<typeof ActivityNavigationDebugSchema>;

export const ActivityDebugSchema = z.object({
  sequenceIndex: z.number().int().nonnegative(),
  sequenceLength: z.number().int().positive(),
  progression: z.array(z.string()),
  requiredSkills: z.array(z.string()),
  introducedSkills: z.array(z.string()),
  navigation: ActivityNavigationDebugSchema.optional(),
});

export type ActivityDebug = z.infer<typeof ActivityDebugSchema>;
