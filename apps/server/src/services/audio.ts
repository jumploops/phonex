import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { audioRenderTargetsForWordPlan, seedWordPlanByNormalized } from "@phonex/phonics";
import {
  AudioAssetRefSchema,
  WordPlanSchema,
  type AudioAssetKind,
  type AudioAssetRef,
  type WordPlan,
} from "@phonex/shared/phonics";
import { eq } from "drizzle-orm";

import { db } from "../db/client.js";
import { activities, audioAssets, type ActivityRow, type AudioAssetRow } from "../db/schema.js";
import { env } from "../env.js";

const currentFile = fileURLToPath(import.meta.url);
const repoRoot = resolve(dirname(currentFile), "../../../..");
const audioCacheRoot = resolve(repoRoot, "data/audio-cache");

const AUDIO_PLAN_VERSION = "phonex-audio-plan-v4";
const AUDIO_RESPONSE_FORMAT = "mp3";
const AUDIO_MIME_TYPE = "audio/mpeg";

const MAX_AUDIO_DURATION_MS: Record<AudioAssetKind, number> = {
  phoneme_demo: 2500,
  blend_demo: 4000,
  word_demo: 5000,
  coach_prompt: 5000,
  success_prompt: 3500,
  hint_prompt: 3500,
};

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

type GeneratedAudio = {
  buffer: Buffer;
  descriptor: AudioRequestDescriptor;
  durationMs: number;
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
    const existing = await findUsableCachedAudioAsset(descriptor);
    if (!existing) continue;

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
  return audioRenderTargetsForWordPlan(wordPlan).map((target) => ({
    stepId: target.targetId,
    label: target.displayLabel,
    kind: target.kind,
    model: env.OPENAI_TTS_MODEL,
    voice: env.OPENAI_TTS_VOICE,
    inputText: target.inputText,
    instructions: target.instructions,
  }));
}

async function getOrCreateAudioAsset(
  descriptor: AudioRequestDescriptor,
): Promise<{ asset: AudioAssetRow; status: AudioCacheStatus }> {
  const existing = await findUsableCachedAudioAsset(descriptor);
  if (existing) {
    return { asset: existing, status: "hit" };
  }

  const generated = await generateValidatedSpeechMp3(descriptor);
  const cacheKey = makeAudioCacheKey(generated.descriptor);
  const relativeFilePath = relativeAudioFilePath(cacheKey);
  const absoluteFilePath = resolve(repoRoot, relativeFilePath);
  const existingForKey = await db.query.audioAssets.findFirst({
    where: eq(audioAssets.cacheKey, cacheKey),
  });

  await mkdir(dirname(absoluteFilePath), { recursive: true });
  await writeFile(absoluteFilePath, generated.buffer);

  const [asset] = await db
    .insert(audioAssets)
    .values({
      id: existingForKey?.id ?? `aud_${randomUUID()}`,
      cacheKey,
      kind: generated.descriptor.kind,
      model: generated.descriptor.model,
      voice: generated.descriptor.voice,
      inputText: generated.descriptor.inputText,
      instructions: generated.descriptor.instructions,
      filePath: relativeFilePath,
      mimeType: AUDIO_MIME_TYPE,
      durationMs: generated.durationMs,
    })
    .onConflictDoUpdate({
      target: audioAssets.cacheKey,
      set: {
        kind: generated.descriptor.kind,
        model: generated.descriptor.model,
        voice: generated.descriptor.voice,
        inputText: generated.descriptor.inputText,
        instructions: generated.descriptor.instructions,
        filePath: relativeFilePath,
        mimeType: AUDIO_MIME_TYPE,
        durationMs: generated.durationMs,
      },
    })
    .returning();

  if (!asset) {
    throw new Error("Failed to persist audio asset metadata.");
  }

  return { asset, status: existingForKey ? "regenerated" : "generated" };
}

async function findUsableCachedAudioAsset(
  descriptor: AudioRequestDescriptor,
): Promise<AudioAssetRow | undefined> {
  for (const candidate of audioGenerationDescriptors(descriptor)) {
    const cacheKey = makeAudioCacheKey(candidate);
    const existing = await db.query.audioAssets.findFirst({
      where: eq(audioAssets.cacheKey, cacheKey),
    });

    if (!existing) continue;
    if (!(await fileExists(absoluteAudioPathForAsset(existing)))) continue;

    const durationMs = existing.durationMs ?? (await estimateCachedAudioDuration(existing));
    if (durationMs === null) continue;
    if (durationMs > maxDurationMsForKind(existing.kind)) continue;

    if (existing.durationMs === null) {
      const [updated] = await db
        .update(audioAssets)
        .set({ durationMs })
        .where(eq(audioAssets.id, existing.id))
        .returning();

      if (updated) return updated;
    }

    return existing;
  }

  return undefined;
}

async function estimateCachedAudioDuration(asset: AudioAssetRow): Promise<number | null> {
  const file = await readFile(absoluteAudioPathForAsset(asset));
  return estimateMp3DurationMs(file);
}

async function generateValidatedSpeechMp3(
  descriptor: AudioRequestDescriptor,
): Promise<GeneratedAudio> {
  const maxDurationMs = maxDurationMsForKind(descriptor.kind);
  let lastDurationMs: number | null = null;

  for (const candidate of audioGenerationDescriptors(descriptor)) {
    const buffer = await generateSpeechMp3(candidate);
    const durationMs = estimateMp3DurationMs(buffer);

    if (durationMs === null) {
      throw new AudioProviderError(
        `Could not measure generated ${candidate.kind} audio duration for "${candidate.label}". Audio was not cached.`,
      );
    }

    if (durationMs <= maxDurationMs) {
      return {
        buffer,
        descriptor: candidate,
        durationMs,
      };
    }

    lastDurationMs = durationMs;
  }

  throw new AudioProviderError(
    `Generated ${descriptor.kind} audio for "${descriptor.label}" was too long after retry: ${lastDurationMs ?? "unknown"} ms > ${maxDurationMs} ms. Audio was not cached.`,
  );
}

function audioGenerationDescriptors(
  descriptor: AudioRequestDescriptor,
): AudioRequestDescriptor[] {
  return [descriptor, strictRetryDescriptor(descriptor)];
}

function strictRetryDescriptor(descriptor: AudioRequestDescriptor): AudioRequestDescriptor {
  return {
    ...descriptor,
    instructions:
      `${descriptor.instructions} ` +
      `Strict retry: keep the entire clip under ${maxDurationMsForKind(descriptor.kind)} milliseconds. ` +
      "Say it once only. Do not sing, hold, repeat, trail off, or add silence.",
  };
}

function maxDurationMsForKind(kind: AudioAssetKind): number {
  return MAX_AUDIO_DURATION_MS[kind] ?? 3000;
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

function estimateMp3DurationMs(buffer: Buffer): number | null {
  let offset = skipId3v2Header(buffer);
  let frameCount = 0;
  let sampleCount = 0;
  let sampleRate = 0;

  while (offset + 4 <= buffer.length) {
    const frame = parseMp3FrameHeader(buffer, offset);

    if (!frame) {
      offset += 1;
      continue;
    }

    frameCount += 1;
    sampleCount += frame.samplesPerFrame;
    sampleRate = frame.sampleRate;
    offset += frame.frameSize;
  }

  if (frameCount === 0 || sampleRate === 0) return null;

  return Math.round((sampleCount / sampleRate) * 1000);
}

function skipId3v2Header(buffer: Buffer): number {
  if (buffer.length < 10 || buffer.toString("latin1", 0, 3) !== "ID3") return 0;

  const size =
    (((buffer[6] ?? 0) & 0x7f) << 21) |
    (((buffer[7] ?? 0) & 0x7f) << 14) |
    (((buffer[8] ?? 0) & 0x7f) << 7) |
    ((buffer[9] ?? 0) & 0x7f);
  const hasFooter = Boolean((buffer[5] ?? 0) & 0x10);

  return 10 + size + (hasFooter ? 10 : 0);
}

function parseMp3FrameHeader(
  buffer: Buffer,
  offset: number,
): { frameSize: number; sampleRate: number; samplesPerFrame: number } | null {
  const b0 = buffer[offset];
  const b1 = buffer[offset + 1];
  const b2 = buffer[offset + 2];

  if (b0 === undefined || b1 === undefined || b2 === undefined) return null;
  if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return null;

  const versionBits = (b1 >> 3) & 0x03;
  const layerBits = (b1 >> 1) & 0x03;
  const bitrateIndex = (b2 >> 4) & 0x0f;
  const sampleRateIndex = (b2 >> 2) & 0x03;
  const padding = (b2 >> 1) & 0x01;

  if (versionBits === 0x01 || layerBits === 0 || bitrateIndex === 0 || bitrateIndex === 0x0f) {
    return null;
  }
  if (sampleRateIndex === 0x03) return null;

  const version: 1 | 2 | 2.5 =
    versionBits === 0x03 ? 1 : versionBits === 0x02 ? 2 : 2.5;
  const layer: 1 | 2 | 3 = layerBits === 0x03 ? 1 : layerBits === 0x02 ? 2 : 3;
  const sampleRate = sampleRateForVersion(version, sampleRateIndex);
  const bitrateKbps = bitrateForFrame(version, layer, bitrateIndex);
  if (!sampleRate || !bitrateKbps) return null;

  const samplesPerFrame = samplesPerMp3Frame(version, layer);
  const frameSize =
    layer === 1
      ? Math.floor(((12 * bitrateKbps * 1000) / sampleRate + padding) * 4)
      : Math.floor(
          (((layer === 3 && version !== 1 ? 72 : 144) * bitrateKbps * 1000) /
            sampleRate) +
            padding,
        );

  if (frameSize <= 4) return null;

  return {
    frameSize,
    sampleRate,
    samplesPerFrame,
  };
}

function sampleRateForVersion(version: 1 | 2 | 2.5, index: number): number {
  const rates = {
    1: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    2.5: [11025, 12000, 8000],
  } as const;

  return rates[version][index] ?? 0;
}

function bitrateForFrame(version: 1 | 2 | 2.5, layer: 1 | 2 | 3, index: number): number {
  const mpeg1 = {
    1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  } as const;
  const mpeg2 = {
    1: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  } as const;

  return (version === 1 ? mpeg1[layer] : mpeg2[layer])[index] ?? 0;
}

function samplesPerMp3Frame(version: 1 | 2 | 2.5, layer: 1 | 2 | 3): number {
  if (layer === 1) return 384;
  if (layer === 2) return 1152;
  return version === 1 ? 1152 : 576;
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
