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
- Purpose: Opens and manages the server-side Realtime sideband WebSocket for a browser WebRTC call, logs prompt/session-update context for diagnostics, buffers provider function-call events until a completed tool-only response, schedules conductor-owned post-speech actions, and publishes authoritative guided turn-state patches when learner invites complete.
- Key exports or entry points: `startRealtimeSideband`, `sendRealtimeOverrideHandoff`, `sendRealtimeAppAudioCompleteHandoff`.
- Important dependencies: `ws`, OpenAI Realtime sideband URL, prompt tool schemas, practice state snapshots, Realtime tool dispatcher, session event hub. Function-call outputs are sent only after completed tool-only provider responses. Mixed spoken/tool responses are not answered with provider tool output; recoverable mixed `advance_after_success` calls are executed as backend-only post-speech conductor actions so the flow does not strand after the tutor says it will check progress. Stale mixed advancement can be rebased once when the submitted target still matches the current learner target; otherwise the sideband creates a concrete retry prompt before listening again. The sideband keeps bounded tool-call and outbound tool-output debug history keyed by provider call ID so provider errors such as `invalid_tool_call_id` can be correlated after dispatch. Tutor speech can schedule post-speech conductor actions such as current-activity modeling, mixed advance recovery, or `listening_for_attempt`; scheduled actions are canceled on overrides, canceled responses, stale activity/revision checks, or sideband replacement.

### `realtimeTools.ts`
- Purpose: Validates and dispatches backend-owned Realtime and conductor function tools.
- Key exports or entry points: `dispatchRealtimeTool`.
- Important dependencies: activity service, audio prewarm service, conductor state, practice session service, session event hub, tool event persistence. `wait_for_user` is the no-op Realtime tool for silence/background/non-addressed audio. `model_current_activity` and `play_current_step` remain backend actions, but the primary guided flow triggers modeling from the sideband conductor after tutor audio stops. Successful prototype advancement updates backend state and returns no immediate UI patch; the sideband follow-up schedules the next conductor-owned model action.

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
- Important contracts: `profile_dev_adult` is the fixed local adult tester profile ID; repeated current-activity reads return the active activity instead of duplicating it; active activity changes increment `practice_sessions.state_revision`; previous navigation reactivates a historical activity row when available and otherwise creates an explicit fallback; TTS generation is called only for cache misses or missing files; generated audio must pass kind-specific duration limits before cache insert; Realtime calls do not expose provider secrets or privileged session config to the browser and are rejected until the current activity audio is ready; Realtime product actions must be executed through current-state backend tools and visible tool events; sideband session updates publish a debug prompt log with current state, tool names, and generated instructions but no provider secret; sideband tool dispatch waits for completed tool-only provider responses before sending `function_call_output`; sideband diagnostics log function-call buffering, response output summaries, outbound tool-output sends, and provider error correlation; mixed spoken/tool responses are logged and not answered with provider tool output; mixed spoken `advance_after_success` calls are recovered after tutor output audio stops and either rebase onto the current revision when target-safe, speak a retry prompt, or schedule the normal next-modeling transition; canceled or non-completed responses must not dispatch buffered tool calls; app-audio modeling is conductor-owned and runs only after tutor output audio stops plus a short handoff gap; successful advancement must finish the spoken next-item transition before next modeling audio starts; sideband response completion owns post-invite `listening_for_attempt` UI patches; stale sideband connections must not dispatch tool calls after replacement; live-gap repeat tracking is in-memory prototype conductor state and must be replaced or reconciled with persisted attempts in Milestone 6.

## TODOs / Technical Debt

- [ ] Replace fixed dev profile assumptions when real account or parent ownership exists.
- [ ] Revisit isolated stop-consonant TTS clips after manual audio review.
- [ ] Revisit previous-navigation reactivation semantics when Milestone 6 attempt records exist.
