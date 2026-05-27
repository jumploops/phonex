import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { seedWordPlanByNormalized } from "@phonex/phonics";
import {
  AudioAssetRefSchema,
  WordPlanSchema,
  type AudioAssetKind,
  type AudioAssetRef,
  type BlendStep,
  type GraphemePlan,
  type WordPlan,
} from "@phonex/shared/phonics";
import { eq } from "drizzle-orm";

import { db } from "../db/client.js";
import { activities, audioAssets, type ActivityRow, type AudioAssetRow } from "../db/schema.js";
import { env } from "../env.js";

const currentFile = fileURLToPath(import.meta.url);
const repoRoot = resolve(dirname(currentFile), "../../../..");
const audioCacheRoot = resolve(repoRoot, "data/audio-cache");

const AUDIO_PLAN_VERSION = "phonex-audio-plan-v1";
const AUDIO_RESPONSE_FORMAT = "mp3";
const AUDIO_MIME_TYPE = "audio/mpeg";

type AudioCacheStatus = "hit" | "generated" | "regenerated";

type AudioRequestDescriptor = {
  stepId: string | null;
  label: string;
  kind: AudioAssetKind;
  model: string;
  voice: string;
  inputText: string;
  instructions: string;
};

type PrewarmResult = {
  stepId: string | null;
  label: string;
  kind: AudioAssetKind;
  status: AudioCacheStatus;
  asset: AudioAssetRef;
};

export type PrewarmAudioResult = {
  assets: AudioAssetRef[];
  results: PrewarmResult[];
  debug: {
    cacheHits: number;
    generated: number;
    regenerated: number;
    providerModel: string;
    voice: string;
  };
};

export class AudioProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AudioProviderError";
  }
}

export class AudioInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AudioInputError";
  }
}

export class AudioFileMissingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AudioFileMissingError";
  }
}

export function makeAudioCacheKey(input: {
  kind: AudioAssetKind;
  model: string;
  voice: string;
  inputText: string;
  instructions: string;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        audioPlanVersion: AUDIO_PLAN_VERSION,
        responseFormat: AUDIO_RESPONSE_FORMAT,
        kind: input.kind,
        model: input.model,
        voice: input.voice,
        inputText: input.inputText,
        instructions: input.instructions,
      }),
    )
    .digest("hex");
}

export async function prewarmAudioAssets(input: {
  activityId?: string;
  word?: string;
}): Promise<PrewarmAudioResult> {
  const wordPlan = await wordPlanForPrewarmInput(input);
  return prewarmAudioAssetsForWordPlan(wordPlan);
}

export async function prewarmAudioAssetsForWordPlan(
  wordPlan: WordPlan,
): Promise<PrewarmAudioResult> {
  const descriptors = audioDescriptorsForWordPlan(wordPlan);
  const results: PrewarmResult[] = [];
  let cacheHits = 0;
  let generated = 0;
  let regenerated = 0;

  for (const descriptor of descriptors) {
    const { asset, status } = await getOrCreateAudioAsset(descriptor);
    const ref = serializeAudioAssetRef(asset, descriptor);

    results.push({
      stepId: descriptor.stepId,
      label: descriptor.label,
      kind: descriptor.kind,
      status,
      asset: ref,
    });

    if (status === "hit") cacheHits += 1;
    if (status === "generated") generated += 1;
    if (status === "regenerated") regenerated += 1;
  }

  return {
    assets: results.map((result) => result.asset),
    results,
    debug: {
      cacheHits,
      generated,
      regenerated,
      providerModel: env.OPENAI_TTS_MODEL,
      voice: env.OPENAI_TTS_VOICE,
    },
  };
}

export async function getAvailableAudioAssetRefsForWordPlan(
  wordPlan: WordPlan,
): Promise<AudioAssetRef[]> {
  const refs: AudioAssetRef[] = [];

  for (const descriptor of audioDescriptorsForWordPlan(wordPlan)) {
    const cacheKey = makeAudioCacheKey(descriptor);
    const existing = await db.query.audioAssets.findFirst({
      where: eq(audioAssets.cacheKey, cacheKey),
    });

    if (!existing) continue;
    if (!(await fileExists(absoluteAudioPathForAsset(existing)))) continue;

    refs.push(serializeAudioAssetRef(existing, descriptor));
  }

  return refs;
}

export async function getAudioAssetById(
  audioAssetId: string,
): Promise<AudioAssetRow | undefined> {
  return db.query.audioAssets.findFirst({
    where: eq(audioAssets.id, audioAssetId),
  });
}

export async function openAudioAssetStream(
  asset: AudioAssetRow,
): Promise<ReturnType<typeof createReadStream>> {
  const absolutePath = absoluteAudioPathForAsset(asset);
  if (!(await fileExists(absolutePath))) {
    throw new AudioFileMissingError(`Cached audio file is missing for asset ${asset.id}.`);
  }

  return createReadStream(absolutePath);
}

function audioDescriptorsForWordPlan(wordPlan: WordPlan): AudioRequestDescriptor[] {
  return wordPlan.blendSteps.map((step) => descriptorForBlendStep(wordPlan, step));
}

function descriptorForBlendStep(
  wordPlan: WordPlan,
  step: BlendStep,
): AudioRequestDescriptor {
  const grapheme = graphemeForStep(wordPlan, step);

  return {
    stepId: step.id,
    label: step.label,
    kind: step.audioAssetKind,
    model: env.OPENAI_TTS_MODEL,
    voice: env.OPENAI_TTS_VOICE,
    inputText: inputTextForStep(wordPlan, step, grapheme),
    instructions: instructionsForStep(wordPlan, step, grapheme),
  };
}

function graphemeForStep(wordPlan: WordPlan, step: BlendStep): GraphemePlan {
  const graphemeId = step.graphemeIds[step.graphemeIds.length - 1];
  const grapheme = wordPlan.graphemes.find((candidate) => candidate.id === graphemeId);

  if (!grapheme) {
    throw new AudioInputError(`Step ${step.id} references an unknown grapheme.`);
  }

  return grapheme;
}

function inputTextForStep(
  wordPlan: WordPlan,
  step: BlendStep,
  grapheme: GraphemePlan,
): string {
  if (step.audioAssetKind === "word_demo") return wordPlan.displayWord;
  if (step.audioAssetKind === "blend_demo") return step.label;

  const phonemeInputs: Partial<Record<string, string>> = {
    AE: "aaa",
    F: "ffff",
    M: "mmmm",
    N: "nnnn",
    R: "rrrr",
    S: "ssss",
  };

  return phonemeInputs[grapheme.phonemeKey] ?? grapheme.text;
}

function instructionsForStep(
  wordPlan: WordPlan,
  step: BlendStep,
  grapheme: GraphemePlan,
): string {
  if (step.audioAssetKind === "word_demo") {
    return `Say only the word "${wordPlan.displayWord}" once, clearly and warmly for early reading practice.`;
  }

  if (step.audioAssetKind === "blend_demo") {
    return `Say only the blended phonics sound "${step.label}" once. Keep it smooth and do not add extra words.`;
  }

  if (grapheme.soundType === "stop") {
    return `Say only the quick ${grapheme.ipa} phonics sound. Do not say the letter name and do not add a vowel after it.`;
  }

  return `Say only the ${grapheme.ipa} phonics sound, gently stretched for early reading practice. Do not say the letter name or any extra words.`;
}

async function getOrCreateAudioAsset(
  descriptor: AudioRequestDescriptor,
): Promise<{ asset: AudioAssetRow; status: AudioCacheStatus }> {
  const cacheKey = makeAudioCacheKey(descriptor);
  const relativeFilePath = relativeAudioFilePath(cacheKey);
  const absoluteFilePath = resolve(repoRoot, relativeFilePath);
  const existing = await db.query.audioAssets.findFirst({
    where: eq(audioAssets.cacheKey, cacheKey),
  });

  if (existing && (await fileExists(absoluteAudioPathForAsset(existing)))) {
    return { asset: existing, status: "hit" };
  }

  const audioBuffer = await generateSpeechMp3(descriptor);
  await mkdir(dirname(absoluteFilePath), { recursive: true });
  await writeFile(absoluteFilePath, audioBuffer);

  const [asset] = await db
    .insert(audioAssets)
    .values({
      id: existing?.id ?? `aud_${randomUUID()}`,
      cacheKey,
      kind: descriptor.kind,
      model: descriptor.model,
      voice: descriptor.voice,
      inputText: descriptor.inputText,
      instructions: descriptor.instructions,
      filePath: relativeFilePath,
      mimeType: AUDIO_MIME_TYPE,
      durationMs: null,
    })
    .onConflictDoUpdate({
      target: audioAssets.cacheKey,
      set: {
        kind: descriptor.kind,
        model: descriptor.model,
        voice: descriptor.voice,
        inputText: descriptor.inputText,
        instructions: descriptor.instructions,
        filePath: relativeFilePath,
        mimeType: AUDIO_MIME_TYPE,
        durationMs: null,
      },
    })
    .returning();

  if (!asset) {
    throw new Error("Failed to persist audio asset metadata.");
  }

  return { asset, status: existing ? "regenerated" : "generated" };
}

async function generateSpeechMp3(descriptor: AudioRequestDescriptor): Promise<Buffer> {
  if (!env.OPENAI_API_KEY) {
    throw new AudioProviderError(
      "OPENAI_API_KEY is required to generate missing TTS audio assets.",
    );
  }

  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: descriptor.model,
          voice: descriptor.voice,
          input: descriptor.inputText,
          instructions: descriptor.instructions,
          response_format: AUDIO_RESPONSE_FORMAT,
        }),
      });

      if (!response.ok) {
        const detail = await response.text();
        const message = `OpenAI TTS request failed with ${response.status}: ${detail.slice(0, 500)}`;
        if (response.status < 500 || attempt === 2) {
          throw new AudioProviderError(message);
        }

        lastError = new AudioProviderError(message);
        await delay(250);
        continue;
      }

      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (attempt === 2) break;
      await delay(250);
    }
  }

  if (lastError instanceof AudioProviderError) throw lastError;
  if (lastError instanceof Error) {
    throw new AudioProviderError(`OpenAI TTS request failed: ${lastError.message}`);
  }

  throw new AudioProviderError("OpenAI TTS request failed.");
}

async function wordPlanForPrewarmInput(input: {
  activityId?: string;
  word?: string;
}): Promise<WordPlan> {
  if (input.activityId) {
    const activity = await db.query.activities.findFirst({
      where: eq(activities.id, input.activityId),
    });

    if (!activity) {
      throw new AudioInputError(`Activity not found: ${input.activityId}`);
    }

    return wordPlanForActivity(activity);
  }

  if (input.word) {
    const normalized = input.word.trim().toLowerCase();
    const plan = seedWordPlanByNormalized.get(normalized);

    if (!plan) {
      throw new AudioInputError(`No seed word plan found for "${normalized}".`);
    }

    return plan;
  }

  throw new AudioInputError("Provide exactly one of activityId or word.");
}

function wordPlanForActivity(activity: ActivityRow): WordPlan {
  return WordPlanSchema.parse(activity.wordPlanJson);
}

function serializeAudioAssetRef(
  asset: AudioAssetRow,
  descriptor: AudioRequestDescriptor,
): AudioAssetRef {
  return AudioAssetRefSchema.parse({
    id: asset.id,
    stepId: descriptor.stepId,
    label: descriptor.label,
    kind: asset.kind,
    url: `/api/audio-assets/${encodeURIComponent(asset.id)}`,
    cacheKey: asset.cacheKey,
    model: asset.model,
    voice: asset.voice,
    inputText: asset.inputText,
    instructions: asset.instructions,
    mimeType: asset.mimeType,
    durationMs: asset.durationMs,
    createdAt: asset.createdAt.toISOString(),
  });
}

function relativeAudioFilePath(cacheKey: string): string {
  return `data/audio-cache/${cacheKey.slice(0, 2)}/${cacheKey}.${AUDIO_RESPONSE_FORMAT}`;
}

function absoluteAudioPathForAsset(asset: AudioAssetRow): string {
  const absolutePath = resolve(repoRoot, asset.filePath);
  const rootWithSeparator = `${audioCacheRoot}${sep}`;

  if (absolutePath !== audioCacheRoot && !absolutePath.startsWith(rootWithSeparator)) {
    throw new AudioFileMissingError(`Audio asset path is outside the local cache: ${asset.id}.`);
  }

  return absolutePath;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolveDelay) => {
    setTimeout(resolveDelay, ms);
  });
}
