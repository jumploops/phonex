# Phase 7: Audio Duration Guardrails

## Goal

Prevent malformed generated TTS clips, such as a 14-second stretched vowel, from entering or remaining in the local audio cache.

## Scope

In scope:

- measure generated MP3 duration before cache insert
- reject clips that exceed kind-specific duration limits
- retry rejected generations with stricter duration instructions
- persist measured `durationMs` for accepted clips
- bump `AUDIO_PLAN_VERSION` after prompt/duration policy changes
- add a simple cache reset/regeneration note for adult testing

Out of scope:

- human-recorded phonics assets
- production audio review tooling
- automatic waveform/phoneme quality scoring
- broad replacement of OpenAI TTS provider behavior

## Proposed Fixes

### 1. Measure Before Caching

After `generateSpeechMp3` returns bytes, estimate MP3 duration before writing the file and inserting `audio_assets`.

Fast v0 options:

- implemented: use a small local MP3 frame-header parser in `apps/server/src/services/audio.ts`
- not used: shelling out to `ffprobe`, because that would add a new local runtime dependency
- not used: browser decoding, because that is too late after a bad clip has entered the backend cache

Persist the measured value in the existing `audio_assets.duration_ms` column.

### 2. Enforce Kind-Specific Limits

Initial limits:

| Kind | Max Duration |
|------|--------------|
| `phoneme_demo` | 2500 ms |
| `blend_demo` | 4000 ms |
| `word_demo` | 5000 ms |

If a generated clip exceeds the limit:

1. Do not write it to `data/audio-cache/`.
2. Do not insert or update `audio_assets`.
3. Retry once with a stricter instruction suffix.
4. If the retry is still too long, return an `AudioProviderError` that includes label, kind, measured duration, and max duration.

### 3. Tighten Vowel Prompting

The current short-a prompt can invite too much stretching. Update the phoneme rendering contract so vowel clips are brief but clear.

Example direction:

```text
Say only the short-a /æ/ sound once, clearly and briefly, under one second.
Do not say cue words, sing, hold, repeat, or add words.
```

For continuous consonants, keep a gentle stretch but still cap duration.

For stop consonants, keep clips very short and reject any extra syllable/word-like output where duration suggests runaway generation.

### 4. Cache Invalidation

Bump `AUDIO_PLAN_VERSION` in `apps/server/src/services/audio.ts` when duration limits or prompt wording changes. This keeps old cache files from being selected by deterministic cache keys.

Fast manual reset remains:

```bash
psql "$DATABASE_URL" -c "truncate table audio_assets;"
find data/audio-cache -type f -name '*.mp3' -delete
```

The first command is enough to force regeneration through the app. The second removes orphaned files too.

## Acceptance Criteria

- [x] `phoneme_demo` clips longer than 2500 ms are rejected before cache insert.
- [x] Accepted generated clips persist non-null `durationMs`.
- [x] A too-long clip retries once with stricter instructions.
- [x] Repeated failure returns a clear provider error instead of caching bad audio.
- [x] `AUDIO_PLAN_VERSION` is bumped with the prompt/validation change.
- [x] Adult tester can reset/regenerate cache using documented commands.

## Dependencies

- Existing TTS cache in `apps/server/src/services/audio.ts`.
- Existing `audio_assets.duration_ms` column.
- Existing phonics audio render targets in `packages/phonics/src/index.ts`.

## Open Questions

- Resolved for v0: use a local MP3 frame-header parser and revisit only if generated MP3s expose parser gaps.
- Should the app expose a dev-only "regenerate this clip" button, or is full cache reset enough for v0?
- Should duration limits vary by phoneme sound type once we have more manual review data?
