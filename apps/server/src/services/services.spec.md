# services

Domain services for adult dev profile, practice session lifecycle, and deterministic activity progression.

## Files

### `practice.ts`
- Purpose: Creates and reads the adult dev profile and practice sessions.
- Key exports or entry points: `ensureDevProfile`, `createPracticeSession`, `getPracticeSession`, `updatePracticeSessionRealtimeCallId`, `endPracticeSession`, `resetDevData`, serializers.
- Important dependencies: Drizzle client, `profiles`, `practiceSessions`, `activities`.

### `activities.ts`
- Purpose: Ensures seed words, creates or returns the active activity, advances the deterministic sequence, and serializes activity responses.
- Key exports or entry points: `getOrCreateCurrentActivity`, `advanceToNextActivity`, `getActivityById`, `serializeActivity`, `debugForActivity`, `serializeActivityResponse`.
- Important dependencies: `@phonex/phonics`, shared phonics schemas, Drizzle client, `words`, `activities`, `practiceSessions`, audio asset refs.

### `audio.ts`
- Purpose: Builds deterministic audio cache keys, generates missing TTS clips, writes local MP3 files, persists metadata, serves cached streams, and serializes audio asset refs.
- Key exports or entry points: `prewarmAudioAssets`, `prewarmAudioAssetsForWordPlan`, `getAvailableAudioAssetRefsForWordPlan`, `getAudioAssetById`, `openAudioAssetStream`.
- Important dependencies: OpenAI `audio/speech` endpoint through `fetch`, local filesystem, `audioAssets`, seed word plans.

### `realtime.ts`
- Purpose: Validates local adult dev sessions, builds Realtime tutor session config, exchanges browser SDP offers for provider SDP answers, stores returned call IDs, and starts sideband control when a call ID is available.
- Key exports or entry points: `createRealtimeCall`, `RealtimeInputError`, `RealtimeProviderError`.
- Important dependencies: OpenAI `/v1/realtime/calls`, `@phonex/prompts`, `@phonex/shared/api`, practice session service, current activity service, sideband service.

### `sideband.ts`
- Purpose: Opens and manages the server-side Realtime sideband WebSocket for a browser WebRTC call.
- Key exports or entry points: `startRealtimeSideband`, `updateRealtimeActivityContext`.
- Important dependencies: `ws`, OpenAI Realtime sideband URL, prompt tool schemas, Realtime tool dispatcher, session event hub.

### `realtimeTools.ts`
- Purpose: Validates and dispatches backend-owned Realtime function tools.
- Key exports or entry points: `dispatchRealtimeTool`.
- Important dependencies: activity service, audio prewarm service, practice session service, session event hub, tool event persistence.

### `sessionEvents.ts`
- Purpose: In-memory local SSE broadcaster for session UI patches.
- Key exports or entry points: `sessionEventHub`.
- Important dependencies: shared `UiPatchSchema` and `SessionEventSchema`.

### `toolEvents.ts`
- Purpose: Persists and serializes Realtime tool calls, results, and failures.
- Key exports or entry points: `startToolEvent`, `completeToolEvent`, `failToolEvent`, `listRecentToolEvents`, `serializeToolEvent`.
- Important dependencies: Drizzle client and `toolEvents` table.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres via the database client.
- Internal dependencies: database schema, deterministic seed word plans, local audio cache files, and prompt builders.
- Important contracts: `profile_dev_adult` is the fixed local adult tester profile ID; repeated current-activity reads return the active activity instead of duplicating it; TTS generation is called only for cache misses or missing files; Realtime calls do not expose provider secrets or privileged session config to the browser; Realtime product actions must be executed through backend tools and visible tool events.

## TODOs / Technical Debt

- [ ] Replace fixed dev profile assumptions when real account or parent ownership exists.
- [ ] Revisit isolated stop-consonant TTS clips after manual audio review.
