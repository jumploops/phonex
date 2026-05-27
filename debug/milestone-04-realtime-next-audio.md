# Debug: Milestone 4 Realtime Next Context And `sat` Audio

## Environment

- Date: 2026-05-27
- Runtime mode: local adult prototype, Milestone 4 Realtime WebRTC tutor
- Relevant services/dependencies:
  - Vite web app in `apps/web`
  - Fastify API in `apps/server`
  - Local Postgres for sessions, activities, and audio asset metadata
  - Local MP3 cache under `data/audio-cache`
  - OpenAI Realtime only after the tester clicks `Start voice`
  - OpenAI TTS only for missing audio cache files

## Repro Steps

1. Start a local practice session.
2. Reach a CVC word such as `mat`.
3. Start the Realtime voice tutor.
4. Use the slider or `Listen` to play `m`, `ma`, and `mat`.
5. Click `Next` to advance to `sat`.
6. Interact with the Realtime tutor and the slider on `sat`.

## Observed

- After clicking `Next`, the visual activity changes, but the Realtime tutor still behaves as if the previous word is current.
- `mat` plays all three expected cached sound steps: `m`, `ma`, `mat`.
- `sat` plays `s` and `sa`, but the final `sat` step is not heard.

## Expected

- The tutor should know the active on-screen word after `Next`.
- CVC words should expose and play three blend steps:
  - first phoneme demo, such as `s`
  - partial blend demo, such as `sa`
  - final word demo, such as `sat`

## Current Implementation Evidence

- `handleNextActivity` advances the backend activity and replaces React activity state, but it does not notify an active Realtime session or restart it. See `apps/web/src/App.tsx:235`.
- The Realtime browser handle exposes only `close` and `setMuted`; there is no `sendActivityUpdate`, `session.update`, or tool-result path. See `apps/web/src/realtimeClient.ts:26`.
- The browser data channel currently sends only one greeting `response.create` event when it opens. See `apps/web/src/realtimeClient.ts:81`.
- The backend creates the Realtime session config once, using the activity that is active at call creation time. See `apps/server/src/services/realtime.ts:50`.
- The prompt embeds the current word as static instruction text and has `tool_choice: "none"` with no tools. See `packages/prompts/src/index.ts:30` and `packages/prompts/src/index.ts:84`.
- Milestone 5 is the planned owner for sideband tools and deterministic UI patches, including `get_next_activity` and `show_activity`.
- Activity advancement itself is deterministic and stores the next active activity. `mat` and `sat` are consecutive seed words. See `packages/phonics/src/index.ts:22` and `apps/server/src/services/activities.ts:127`.
- The phonics engine does create three steps for CVC words; the final step has `audioAssetKind: "word_demo"`. See `packages/phonics/src/index.ts:78`.
- Audio prewarm requests descriptors for every `wordPlan.blendSteps` entry and returns one asset per descriptor when successful. See `apps/server/src/services/audio.ts:114`.
- The web app resets slider/audio debug state when activity changes, then starts async prewarm for the new activity. See `apps/web/src/App.tsx:144` and `apps/web/src/App.tsx:151`.
- Playback silently falls back to a short synthetic tone when a step has no matching cached asset in `activity.audioAssets`. See `apps/web/src/App.tsx:255` and `apps/web/src/App.tsx:356`.

## Top Hypotheses

### 1. Realtime context is stale by design in Milestone 4

This is the strongest hypothesis for the first issue.

The active Realtime session receives `"mat"` only in the initial backend-owned session config. Clicking `Next` updates the database and React state, but no current-word update is sent to Realtime. Since Milestone 4 intentionally has no sideband tools, no UI patch stream, and no client data-channel state sync beyond the greeting, the tutor has no reliable way to learn that the visible word changed to `sat`.

This looks like expected Milestone 4 limitation rather than a regression in `Next`.

### 2. `sat-b3` is missing from `activity.audioAssets` when playback is attempted

This is the strongest hypothesis for the missing final `sat` sound.

The `sat` word plan should include `sat-b1`, `sat-b2`, and `sat-b3`. If the final word demo asset is absent from the serialized activity or prewarm response, `playStepAudio` will call `playPlaceholderTone` and return without setting an error. That can easily feel like "no `sat` audio" because the fallback tone is not the expected spoken word and the debug panel only shows aggregate clip count.

Things to verify:

- On the `sat` activity, the debug panel should show `Audio clips` as `3 / 3`.
- The expanded audio asset list should include an item with label `sat`, kind `word_demo`, and `stepId` equivalent to `sat-b3`.
- The `POST /api/audio-assets/prewarm` response for the `sat` activity should include three `results`.

### 3. The user can reach the final slider step before async prewarm finishes

The current activity response only includes already-available audio assets. After the visual activity changes, the web app starts a separate prewarm request. During that window, `sat-b3` may not be present in `activity.audioAssets`, especially if TTS generation is happening for a cache miss. The UI says `Prewarming`, but the slider and `Listen` remain active.

If the tester drags the slider before the prewarm response updates state, the final step falls back silently. Once prewarm finishes, trying the final step again should play the cached word if generation succeeded.

### 4. The final asset exists in Postgres but the backing MP3 file is missing

`serializeActivity` only includes assets whose metadata row exists and whose file exists. The prewarm route regenerates missing files, but direct activity reads omit missing-file assets. If `sat-b3` metadata exists without a corresponding MP3, initial activity serialization can return only the first two clips until prewarm regenerates the missing one.

This would also present as `Audio clips 2 / 3` before prewarm finishes.

### 5. Slider threshold behavior may make the final step easy to miss

For three blend steps, the current slider mapping changes to the final step at roughly `66.67`. Values of `66` still map to the second step, while `67` maps to the final step. This probably does not explain "no `sat`" if the slider reaches the right edge, but it is worth checking during manual repro because range controls can emit intermediate values differently across browsers.

## Diagnostics Before Fixing

- Reproduce on `sat` with the debug panel open.
- Record `Activity`, `Sequence`, `Audio cache`, and `Audio clips` immediately after `Next`, then again after prewarm reaches `Cached`.
- Confirm the final `sat` asset appears in the debug audio asset list and can be played from its native `<audio controls>` element.
- Inspect the prewarm request for the `sat` activity:
  - expected `results.length`: `3`
  - expected labels: `s`, `sa`, `sat`
  - expected final kind: `word_demo`
- If `Audio clips` remains `2 / 3`, inspect server logs for `/api/audio-assets/prewarm` errors and verify whether `OPENAI_API_KEY` is available for cache misses.
- If `Audio clips` is `3 / 3` but slider playback still misses `sat`, inspect the browser console for `audio.play()` errors or failed `GET /api/audio-assets/:audioAssetId` requests.
- For Realtime, confirm that the active call ID stays the same after `Next` and that no activity update event is sent over the data channel.

## Proposed Fix Paths

### Realtime Context

- Preferred v0 path: handle this in Milestone 5 with sideband tools and UI patches. The tutor should get current activity through backend-owned tool calls rather than static prompt text.
- Minimal interim option if we need Milestone 4 testing to feel less stale: close and recreate the Realtime call on activity change, or add a small data-channel method that sends a current-activity update after `Next`. This should be treated as temporary because Milestone 5 will replace the flow.

### `sat` Audio

- Make missing step assets visible in the UI/debug state instead of silently playing a placeholder tone.
- Disable or soften slider playback while the current activity is still prewarming.
- Consider prewarming the next activity before or during `Next` so `sat` assets are ready when the screen changes.
- Add a debug listing of expected step IDs versus available audio step IDs for the current activity.

## Current Assessment

The Realtime issue is almost certainly a known Milestone 4 boundary that Milestone 5 is designed to address.

The `sat` audio issue needs one more data point from the debug panel or network response: whether `sat-b3` is absent, still generating, failing to serve, or present but not being played by the slider.
