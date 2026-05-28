# Phase 2: Audio Readiness And Post-Model Handoff

## Goal

Make app-audio readiness and completion explicit so the tutor does not wait for already-loaded audio or miss the learner-turn transition.

## Scope

In scope:

- Add a narrow browser-to-backend event for app audio lifecycle.
- Report `started`, `completed`, and `failed` for app-owned model/playback sequences.
- Include activity ID, state revision, sequence identifier, and result.
- Have the sideband create the post-model invite response only after the browser reports completion.
- Add diagnostics for audio readiness and post-model handoff timing.

Out of scope:

- No streaming of app audio through Realtime.
- No storing raw learner audio.
- No large event bus abstraction.

## Implementation Notes

Current issue to solve:

- The site can have audio assets prewarmed and visible in the UI.
- Realtime can still behave as if audio tools are loading because it does not receive a clear "audio is ready/playing/done" state.

The fix should distinguish:

- `audioAssetsReady`: backend/cache has usable asset refs
- `appAudioPlaying`: browser is actively playing a sequence
- `appAudioDone`: browser finished the sequence and the tutor may invite the learner

The modeling tool should not rely on the model to guess whether browser playback finished. The browser owns playback completion and should report it.

## Acceptance Criteria

- [ ] Browser reports app-audio lifecycle events to the backend.
- [ ] Sideband logs when it receives app-audio completion.
- [ ] Sideband creates the invite response after app-audio completion, not immediately after `model_current_activity`.
- [ ] Tutor does not speak over app audio.
- [ ] Tutor does not say audio is still loading when assets are already ready.
- [ ] Diagnostics show audio readiness and app-audio lifecycle events.

## Dependencies

- Phase 0 event contract check.
- Existing `play_blend_sequence` and `play_audio_and_highlight` UI patches.
- Server session event or client event route.
