# Phase 6: Startup Readiness And Guided Listening

## Goal

Fix the remaining Realtime-guided startup and listening-state gaps so the learner does not need to tap anything in the primary flow. The tutor should start only after the activity is loaded, use concise Phonex startup wording, model the sound through the app, say "Now it's your turn.", and then leave the UI in `listening_for_attempt`.

## Context

Related debug doc:

- [`debug/realtime-startup-listening-state.md`](../../../debug/realtime-startup-listening-state.md)

Current issue summary:

- `waiting_for_tap` is a legacy/manual-mode state from the button-first prototype.
- In the guided Realtime flow, the learner's only required action should be speaking the target sound.
- The browser currently maps every Realtime `response.done` to `waiting_for_tap`, so the UI can regress to `Waiting` immediately after the tutor finishes inviting the learner.
- Realtime can start when only a session exists, before current activity, cached audio, and the UI patch stream are ready.
- The intro still uses older "Reading Buddy" wording and can become verbose because the exact script is split across prompt, sideband startup, and tool result copy.

## Scope

In scope:

- Gate Realtime startup until the browser and backend agree the current activity is ready.
- Treat `waiting_for_tap` as manual/voice-off legacy state, not the primary guided-flow state.
- Replace generic `response.done -> waiting_for_tap` behavior with an explicit guided-flow turn transition.
- Centralize the startup script and update the tutor identity to Phonex.
- Ensure the app, not Realtime speech, plays the practice sound through `model_current_activity`.
- Ensure the post-invite state is `listening_for_attempt`.
- Add enough diagnostics to confirm why voice can or cannot start and why a turn state changed.

Out of scope:

- No production scoring or speech assessment changes.
- No new Realtime session per activity.
- No full removal of manual controls; arrows and taps remain overrides.
- No broad curriculum, phonics, or audio generation rewrite.
- No new provider VAD tuning unless validation shows the listener state is correct but short sounds are still missed.

## Proposed Behavior

Primary guided flow:

1. User starts practice.
2. Browser prewarms the current activity audio.
3. Browser connects the session event stream.
4. Voice can start only after readiness is true.
5. Realtime starts and syncs current activity.
6. Tutor says: "I'm Phonex, your reading buddy. Let's track your progress."
7. Tutor says: "Great, we're on the letter m, let's play the practice sound."
8. Tutor calls `model_current_activity`.
9. Browser plays/highlights the app-owned practice sound.
10. Browser reports app audio completion.
11. Sideband asks Realtime to say only: "Now it's your turn."
12. Once that invite is complete, the UI becomes `listening_for_attempt`.
13. Learner speaks the sound.
14. Realtime submits structured attempt evidence through `advance_after_success`.

Manual controls remain available as overrides, but they should not be required for the main guided path.

## Implementation Notes

### 1. Reframe `waiting_for_tap`

Keep `waiting_for_tap` for now to avoid unnecessary enum churn, but narrow its meaning:

- Use it when voice is not active and the prototype is idle/manual.
- Use it after manual previous/next if no tutor handoff is active.
- Do not use it after the tutor says "Now it's your turn."
- Do not use it as the default result of every Realtime `response.done`.

Target guided turn sequence:

```text
coach_speaking -> app_audio_playing -> processing -> coach_speaking -> listening_for_attempt -> processing
```

Use `processing` as the short app-audio-complete-to-invite handoff state instead of adding a new state for now.

### 2. Add A Startup Readiness Gate

Browser readiness should require:

- `session` exists
- `activity` exists
- `audioStatus === "ready"`
- `eventStreamStatus === "connected"`
- no `audioError`
- no current activity navigation/prewarm operation in progress

The `VoiceControls` button should be disabled until this is true, and `handleStartVoice` should re-check the same readiness before calling `startRealtimeSession`.

Server readiness should also reject unsafe startup:

- `getPracticeStateSnapshot` returns a current activity
- `currentState.audioReadiness.assetsReady === true`
- session belongs to the local adult dev profile

If the backend is not ready, return a clear prototype error. Do not start a Realtime call that will immediately need to recover.

### 3. Centralize Startup Copy

Move the first-turn learner-facing script to a single server-owned contract used by sideband/tool startup:

- intro: "I'm Phonex, your reading buddy. Let's track your progress."
- current-item line for first seed letter: "Great, we're on the letter m, let's play the practice sound."

Generate the current-item phrase from the latest `learnerTarget` and current activity:

- phoneme/letter activity: "the letter {display letter}"
- blend activity: "this sound"
- word activity: "this word"

Keep wording short and deterministic. Avoid model-open-ended instructions such as "give a brief intro" when exact copy is required.

### 4. Make Invite Completion Authoritative

Preferred implementation:

- When sideband sends the app-audio-completed invite response, store an active response reason such as `post_model_invite`.
- When sideband observes the matching invite `response.done`, publish a `set_turn_state` UI patch:
  - `state: "listening_for_attempt"`
  - `source: "sideband:post_model_invite_done"`
  - `cue: "Your turn."`
- Do not publish this patch for canceled, stale, or superseded responses.

This avoids relying on the browser data channel to recover sideband response metadata. It also gives diagnostics one authoritative event for "the tutor finished inviting; listen now."

Fallback implementation if response lifecycle timing is unreliable:

- Have the browser track an expected next state for the active invite response.
- Map only that invite response's completion to `listening_for_attempt`.
- Leave unrelated `response.done` events as no-ops instead of mapping them to `waiting_for_tap`.

### 5. Adjust App-Audio Completion State

When app-owned modeling audio finishes, the browser should not immediately show `Listening` if the tutor still needs to say "Now it's your turn."

Recommended sequence:

- app audio starts: `app_audio_playing`
- app audio completes and report is sent: `processing` with source `ui_patch:play_blend_sequence:done`
- tutor invite audio starts: `coach_speaking`
- invite completes: `listening_for_attempt`

### 6. Diagnostics

Add or verify diagnostics for:

- voice readiness gate inputs and final `canStartVoice`
- disabled-start reason when voice cannot start
- active sideband response reason
- post-invite `set_turn_state` patch
- any ignored `response.done` event and why it was ignored
- whether `waiting_for_tap` occurred while voice was active

The copied diagnostic payload should make it obvious whether the issue is readiness, prompt/startup copy, app-audio handoff, invite lifecycle, or provider VAD.

## Acceptance Criteria

- [ ] Voice cannot start until current activity, audio cache, and event stream are ready.
- [ ] Backend refuses Realtime startup when the current activity audio is not ready.
- [ ] First tutor wording is concise and Phonex-branded.
- [ ] The tutor models first through `model_current_activity`; learner speech is not required to start.
- [ ] The tutor says "Now it's your turn." after app audio completes.
- [ ] The UI enters `listening_for_attempt` after the invite is complete.
- [ ] `response.done` no longer globally maps to `waiting_for_tap`.
- [ ] `waiting_for_tap` is limited to manual/voice-off idle states.
- [ ] Manual previous/next overrides still cancel stale tutor output and model the new activity.
- [ ] Diagnostics explain every startup and guided-listening transition.

## Open Questions And Edge Cases

- Does sideband `response.done` correspond closely enough to audible invite completion, or can it arrive before remote audio playback finishes in the browser?
- If sideband timing is too early, should the browser wait for a provider output-audio completion event before displaying `Listening`?
- If the learner starts speaking while the tutor invite is still playing, should the app cancel tutor audio and move directly to `listening_for_attempt`, or ignore the early input for v0?
- If cached audio fails after voice has started, should the tutor ask the tester to retry, or should the app keep Realtime muted and surface only a debug error?
- Should `waiting_for_tap` eventually be renamed or replaced with a clearer manual-mode state after the guided flow stabilizes?
- For non-letter activities, should the current-item line say "we're on this blend" or avoid reading-dependent labels entirely?

## Dependencies

- Existing learner target fields from Phase 1.
- Existing app-audio lifecycle reporting from Phase 2.
- Existing startup and prompt flow from Phase 3.
- Existing conductor diagnostics from Phase 5.
- Debug analysis in `debug/realtime-startup-listening-state.md`.

