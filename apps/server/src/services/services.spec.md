# services

Domain services for adult dev profile, practice session lifecycle, and deterministic activity progression.

## Files

### `practice.ts`
- Purpose: Creates and reads the adult dev profile and practice sessions.
- Key exports or entry points: `ensureDevProfile`, `createPracticeSession`, `getPracticeSession`, `updatePracticeSessionRealtimeCallId`, `incrementPracticeStateRevision`, `endPracticeSession`, `resetDevData`, serializers.
- Important dependencies: Drizzle client, `profiles`, `practiceSessions`, `activities`.

### `activities.ts`
- Purpose: Ensures seed words, creates or returns the active activity, advances/revisits deterministic sequence items, and serializes activity responses.
- Key exports or entry points: `getOrCreateCurrentActivity`, `advanceToNextActivity`, `navigateToPreviousActivity`, `getActivityById`, `serializeActivity`, `debugForActivity`, `serializeActivityResponse`.
- Important dependencies: `@phonex/phonics`, shared phonics schemas, Drizzle client, `words`, `activities`, `practiceSessions`, audio asset refs.

### `audio.ts`
- Purpose: Builds deterministic audio cache keys from phonics audio render targets, generates missing TTS clips, rejects overlong generated clips before caching, writes local MP3 files, persists metadata, serves cached streams, and serializes audio asset refs.
- Key exports or entry points: `prewarmAudioAssets`, `prewarmAudioAssetsForWordPlan`, `getAvailableAudioAssetRefsForWordPlan`, `getAudioAssetById`, `openAudioAssetStream`.
- Important dependencies: OpenAI `audio/speech` endpoint through `fetch`, local filesystem, `audioAssets`, seed word plans.

### `realtime.ts`
- Purpose: Validates local adult dev sessions and current activity/audio readiness, builds Realtime tutor session config, exchanges browser SDP offers for provider SDP answers, stores returned call IDs, and starts sideband control when a call ID is available.
- Key exports or entry points: `createRealtimeCall`, `RealtimeInputError`, `RealtimeProviderError`.
- Important dependencies: OpenAI `/v1/realtime/calls`, `@phonex/prompts`, `@phonex/shared/api`, practice session service, practice state snapshot service, sideband service.

### `sideband.ts`
- Purpose: Opens and manages the server-side Realtime sideband WebSocket for a browser WebRTC call, logs prompt/session-update context for diagnostics, buffers function-call arguments until the provider finalizes function-call items, tracks sideband-created response lifecycle metadata, and publishes authoritative guided turn-state patches when learner invites complete.
- Key exports or entry points: `startRealtimeSideband`, `sendRealtimeOverrideHandoff`, `sendRealtimeAppAudioCompleteHandoff`.
- Important dependencies: `ws`, OpenAI Realtime sideband URL, prompt tool schemas, practice state snapshots, Realtime tool dispatcher, session event hub.

### `realtimeTools.ts`
- Purpose: Validates and dispatches backend-owned Realtime function tools.
- Key exports or entry points: `dispatchRealtimeTool`.
- Important dependencies: activity service, audio prewarm service, conductor state, practice session service, session event hub, tool event persistence.

### `practiceState.ts`
- Purpose: Builds the authoritative current practice state snapshot used by prompts, sideband updates, and tool result envelopes.
- Key exports or entry points: `getPracticeStateSnapshot`.
- Important dependencies: current activity service, audio cache readiness, conductor state, Drizzle activity history, shared practice state schemas.

### `conductorState.ts`
- Purpose: Tracks prototype in-memory conductor phase, app-audio lifecycle state, learner-facing target cues, stop-consonant-safe learner prompts, and lightweight repeat progress before Milestone 6 scoring persists attempts.
- Key exports or entry points: `conductorSnapshot`, `setConductorPhase`, `recordAppAudioLifecycle`, `recordPrototypeAttemptEvidence`.
- Important dependencies: shared practice state types and word plans.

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
- Important contracts: `profile_dev_adult` is the fixed local adult tester profile ID; repeated current-activity reads return the active activity instead of duplicating it; active activity changes increment `practice_sessions.state_revision`; previous navigation reactivates a historical activity row when available and otherwise creates an explicit fallback; TTS generation is called only for cache misses or missing files; generated audio must pass kind-specific duration limits before cache insert; Realtime calls do not expose provider secrets or privileged session config to the browser and are rejected until the current activity audio is ready; Realtime product actions must be executed through current-state backend tools and visible tool events; sideband session updates publish a debug prompt log with current state, tool names, and generated instructions but no provider secret; sideband tool dispatch buffers argument/item events and waits for completed `response.done` function-call output before sending `function_call_output`; sideband tool follow-ups should provide explicit next-step instructions for state-sync and advancement tools instead of blank response creation; sideband response completion owns post-invite `listening_for_attempt` UI patches; stale sideband connections must not dispatch tool calls after replacement; live-gap repeat tracking is in-memory prototype conductor state and must be replaced or reconciled with persisted attempts in Milestone 6.

## TODOs / Technical Debt

- [ ] Replace fixed dev profile assumptions when real account or parent ownership exists.
- [ ] Revisit isolated stop-consonant TTS clips after manual audio review.
- [ ] Revisit previous-navigation reactivation semantics when Milestone 6 attempt records exist.
