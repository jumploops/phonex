# Phase 5: Realtime Turn State And Audio Arbitration

## Goal

Make Realtime feel like a guide instead of a competing input/output channel.

## Scope

In scope:

- visible coach/app state: waiting, listening, speaking, app audio playing, processing
- backend/UI patch contract for turn state
- audio priority/interruption rules between Realtime speech and cached app audio
- prompt updates so the coach gives one clear next action
- tool outputs that tell the coach when to wait
- model-then-copy tutoring flow
- debug visibility for turn-state transitions

Out of scope:

- Milestone 6 scoring
- production-grade interruption handling
- transcript persistence
- explicit push-to-talk controls

## Implementation Notes

Observed problem:

Realtime may say it will do something while the app simultaneously plays cached audio or moves to a new prompt. This can create overlapping or abrupt audio changes.

Target behavior:

- the tutor models first
- the app can play/highlight the sounds automatically
- the tutor asks the student to copy
- the student can still tap letters or sounds
- those child-initiated sounds take local priority
- the tutor gets the student back on track after the tapping/sound interaction is done

The likely fix is not prompt-only. Add a lightweight turn-state controller shared by:

- sideband tool results
- UI patches
- cached audio playback
- Realtime voice status
- manual controls

Candidate states:

```text
coach_speaking
app_audio_playing
waiting_for_tap
listening_for_attempt
processing
idle
```

Rules should be simple:

- child-triggered app audio owns local playback while a phonics clip is playing
- app audio should interrupt, defer, or suppress overlapping Realtime output where the provider/client makes that possible
- Realtime should wait after requesting `play_phonics_asset` or an automated blend sequence
- learner speech should only be encouraged when state is `listening_for_attempt`
- manual controls should be disabled or de-emphasized when the coach has not asked for them
- no push-to-talk for v0; the turn-state machine should guide listening/speaking expectations
- if the student gets stuck or asks a question, the tutor should be able to answer briefly and return to the current step

## Acceptance Criteria

- [ ] UI clearly shows whether the coach is speaking, listening, waiting, processing, or app audio is playing.
- [ ] Child-triggered cached phonics audio has predictable priority over Realtime speech.
- [ ] Tool output instructs the coach to wait after app audio playback.
- [ ] Tutor can model a sound/word first, then ask the student to copy.
- [ ] Manual controls match the current guided state.
- [ ] Debug panel shows last turn-state transition and source.
- [ ] Adult tester can follow the guided flow without guessing which control to use next.

## Dependencies

- Milestone 5 sideband tools and SSE patches.
- Phase 2 control redesign.
- Phase 4 stepped audio interactions.

## Open Questions

- Can we reliably detect Realtime speaking/listening state from current events, or do we need conservative app-owned state?
- What is the safest concrete interruption behavior available: cancel current Realtime response, mute remote audio, defer app audio, or some combination?
- How should the tutor distinguish a student asking a question from a reading attempt before Milestone 6 scoring exists?
