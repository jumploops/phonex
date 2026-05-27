# services

Domain services for adult dev profile, practice session lifecycle, and deterministic activity progression.

## Files

### `practice.ts`
- Purpose: Creates and reads the adult dev profile and practice sessions.
- Key exports or entry points: `ensureDevProfile`, `createPracticeSession`, `getPracticeSession`, `resetDevData`, serializers.
- Important dependencies: Drizzle client, `profiles`, `practiceSessions`, `activities`.

### `activities.ts`
- Purpose: Ensures seed words, creates or returns the active activity, advances the deterministic sequence, and serializes activity responses.
- Key exports or entry points: `getOrCreateCurrentActivity`, `advanceToNextActivity`, `getActivityById`, `serializeActivity`, `serializeActivityResponse`.
- Important dependencies: `@phonex/phonics`, shared phonics schemas, Drizzle client, `words`, `activities`, `practiceSessions`, audio asset refs.

### `audio.ts`
- Purpose: Builds deterministic audio cache keys, generates missing TTS clips, writes local MP3 files, persists metadata, serves cached streams, and serializes audio asset refs.
- Key exports or entry points: `prewarmAudioAssets`, `prewarmAudioAssetsForWordPlan`, `getAvailableAudioAssetRefsForWordPlan`, `getAudioAssetById`, `openAudioAssetStream`.
- Important dependencies: OpenAI `audio/speech` endpoint through `fetch`, local filesystem, `audioAssets`, seed word plans.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres via the database client.
- Internal dependencies: database schema, deterministic seed word plans, and local audio cache files.
- Important contracts: `profile_dev_adult` is the fixed local adult tester profile ID; repeated current-activity reads return the active activity instead of duplicating it; TTS generation is called only for cache misses or missing files.

## TODOs / Technical Debt

- [ ] Replace fixed dev profile assumptions when real account or parent ownership exists.
- [ ] Revisit isolated stop-consonant TTS clips after manual audio review.
