# Debug: Realtime Startup And Listening State

## Environment

- Date: 2026-05-27
- Runtime mode: local prototype with browser UI, local server, local Postgres, cached TTS audio, and OpenAI Realtime sideband.
- Relevant services/dependencies: Realtime WebRTC client, sideband tool dispatcher, session event stream, app-audio lifecycle endpoint, conductor runtime state.

## Repro Steps

1. Start a fresh practice session.
2. Start the Realtime voice tutor.
3. Wait for the tutor startup flow.
4. Observe whether the stream starts before activity/audio/UI readiness is complete.
5. Observe the intro copy and whether it is concise.
6. After the tutor models the first activity and says it is the learner's turn, watch the turn-state label.

## Observed

- The visible state often shows `Waiting` instead of `Listening` when the tutor is waiting for the learner to say the current sound.
- The startup flow can feel like it begins before the browser has fully loaded the current activity and cached audio.
- The spoken intro is not the desired Phonex-specific script.
- The tutor can produce generic or recovery-style wording, even though the prompt tells it not to say loading/syncing language.

## Expected

- The Realtime stream should not start until the practice session has a current activity, app audio is ready, and the session event stream is connected.
- Startup should follow a deterministic script:
  - "I'm Phonex, your reading buddy. Let's track your progress."
  - "Great, we're on the letter m, let's play the practice sound."
  - The tutor calls the app-audio modeling tool.
  - The app plays the practice sound.
  - The tutor says "Now it's your turn."
  - The visible state transitions to `Listening`.
- Realtime should not rely on the learner speaking first to move the UI from `Waiting` to `Listening`.

## Current Architecture Review

### Browser Startup Readiness

- `VoiceControls` receives `canStart={Boolean(session)}` in `apps/web/src/App.tsx`, so "Start voice" is enabled as soon as a session exists, not when activity, audio, and event-stream readiness are complete.
- `handleStartVoice` only guards against missing `session` or an existing handle before calling `startRealtimeSession`.
- Activity audio is prewarmed asynchronously after activity changes. During that window, `audioStatus` can still be `loading`.
- The session event stream is also connected asynchronously. During that window, `eventStreamStatus` can be `connecting`.
- `createRealtimeCall` snapshots current backend state and starts the sideband immediately. It does not reject or defer startup if the browser-side cached audio or event stream is not ready.

### Startup Prompt And Intro

- The Realtime prompt identifies the assistant as "Reading Buddy", not "Phonex".
- The general prompt asks the model to call `get_current_activity`, then say a tool-provided intro, then call `model_current_activity`.
- `sendStartResponse` sends another instruction to "Start the practice session now" and to say the short intro if the tool result provides one.
- `get_current_activity` currently returns the session-start `spokenPrompt`: "Hi, I'm Reading Buddy. Listen first."
- This means the exact desired learner-facing intro is split across prompt instructions, sideband startup instructions, and a tool result. The model has room to add extra words or use the old identity.

### App-Audio Handoff

- `model_current_activity` publishes a `play_blend_sequence` UI patch and suppresses immediate Realtime follow-up, which is the right high-level direction.
- The browser plays the sequence, sets local turn state to `app_audio_playing`, then calls `endLocalPlayback(..., "listening_for_attempt", ..., "Your turn.")`.
- After local playback completes, the browser reports `completed` to `/api/sessions/:sessionId/app-audio-event`.
- The server records app audio as completed and sets conductor phase to `awaiting_attempt`.
- The server then sends a sideband handoff that tells Realtime to say the learner prompt and wait for one attempt.

### Visible Turn State

- The browser's visible label is driven by local `turnState`, not directly by backend conductor phase.
- `practiceTurnStateFromRealtimeEvent` maps provider `response.done` and `response.output_item.done` to `waiting_for_tap`.
- Realtime audio deltas map to `coach_speaking`; provider `input_audio_buffer.speech_started` maps to `listening_for_attempt`.
- Therefore, after the app audio completes, the browser briefly transitions to `Listening`, then the tutor says the invite, and when that invite response finishes, the browser transitions back to `Waiting`.
- The UI will not move back to `Listening` until the provider emits `input_audio_buffer.speech_started`, which only happens after the learner is already speaking.

## Findings

1. The most likely cause of the `Waiting` label is the generic `response.done -> waiting_for_tap` mapping in the browser. It treats every completed assistant response as a passive waiting state, including the specific invite response whose completion should mean "now listen for the learner."
2. The backend conductor already knows the app audio has completed and sets phase to `awaiting_attempt`, but that state is not pushed into the browser as an authoritative turn-state patch after the tutor finishes speaking.
3. The current app-audio sequence sets `listening_for_attempt` immediately after playback, before the tutor's "your turn" invite. That is premature from a UX standpoint and then gets overwritten by Realtime `coach_speaking` and `response.done` events.
4. Startup is under-gated. The browser can start Realtime with a session but without confirming current activity, `audioStatus === "ready"`, and event-stream connection.
5. The intro is too verbose/non-deterministic because the identity and startup lines are not centralized as exact copy in one place.

## Top Hypotheses

- **H1: Realtime response completion overwrites listening.** The tutor says the learner invite, provider sends `response.done`, and the browser maps that event to `waiting_for_tap`. This exactly matches "it keeps showing waiting instead of listening."
- **H2: Realtime starts before browser readiness.** Because `canStart` is only session-based, sideband startup can race ahead of audio prewarm and SSE readiness. This makes "loading" or recovery language more likely, even though the prompt forbids it.
- **H3: The model lacks a deterministic startup contract.** The exact desired copy and sequence are distributed across prompt, sideband, and tool result, so the model may add preamble or old "Reading Buddy" wording.
- **H4: The system needs an invite-complete turn marker.** We currently know when app audio ends, but we do not know when the specific Realtime invite response has ended in a way the browser can distinguish from other assistant responses.

## Proposed Fix Direction

- Add a frontend readiness gate for starting Realtime:
  - session exists
  - current activity exists
  - `audioStatus === "ready"`
  - `eventStreamStatus === "connected"`
  - no active `audioError`
- Keep the backend robust by also checking `currentState.audioReadiness.assetsReady` before constructing/starting the Realtime call, returning a clear prototype error if not ready.
- Replace the startup spoken prompt with exact Phonex copy:
  - "I'm Phonex, your reading buddy. Let's track your progress."
  - "Great, we're on the letter m, let's play the practice sound."
- Keep startup action deterministic:
  - `get_current_activity`
  - say exact intro/current target line once
  - `model_current_activity`
  - app plays audio
  - app-audio completion handoff asks Realtime to say only "Now it's your turn."
- Add a post-invite turn-state transition:
  - simplest option: tag the app-audio-completed `response.create` metadata with a reason such as `app_audio_invite`, then have the browser map that response's `response.done` to `listening_for_attempt`.
  - alternate option: have the sideband publish a `set_turn_state` patch once it observes the invite response finish.
- Stop setting `listening_for_attempt` at local app-audio completion if the tutor still needs to say "Now it's your turn"; use `coach_speaking` or a neutral waiting/interstitial state until invite completion.

## Open Questions

- Can the browser reliably receive Realtime response metadata for sideband-created responses on the data channel, or should sideband publish the `set_turn_state` patch itself after observing `response.done`?
- Should startup readiness be enforced only in the browser for prototype speed, or also on the server for a stronger contract?
- Should the startup wording vary by item type (`letter`, `blend`, `word`) now, or should Milestone 5.5 keep one simple format based on `learnerTarget.expectedAttemptCue`?

## Validation Script

After fixes, use this trace for the first activity:

1. Start practice and wait until audio cache shows ready and SSE is connected.
2. Start voice.
3. Expected visible states:
   - `coach_speaking` during intro/current-item line
   - `app_audio_playing` during practice sound playback
   - `coach_speaking` during "Now it's your turn."
   - `listening_for_attempt` immediately after the invite response finishes
4. Expected conductor/tool trace:
   - `get_current_activity`
   - `model_current_activity`
   - app audio `started`
   - app audio `completed`
   - app-audio completion handoff
   - no `advance_after_success` until after learner speech

