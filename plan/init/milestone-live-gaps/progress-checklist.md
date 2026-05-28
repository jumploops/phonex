# Progress Checklist: Realtime Live Gaps

Last updated: 2026-05-27

## Phase 0: Baseline Trace And Contract Check

- [ ] Capture fresh-session startup trace.
- [ ] Capture audio readiness versus Realtime loading trace.
- [ ] Confirm app-audio completion event path.
- [ ] Confirm sideband response lifecycle assumptions.

## Phase 1: Learner-Facing State Contract

- [x] Add learner target schema.
- [x] Generate v0 learner target fields.
- [x] Return learner target from current-state tools.
- [x] Expose learner target in diagnostics.

## Phase 2: Audio Readiness And Post-Model Handoff

- [x] Add browser-to-backend app-audio lifecycle event.
- [x] Track audio readiness separately from playback state.
- [x] Create post-model invite after app-audio completion.
- [x] Log audio lifecycle in diagnostics.

## Phase 3: Startup And Prompt Flow

- [x] Rewrite startup response flow.
- [x] Update prompt loading/filler rules.
- [x] Add concrete first-turn intro/invite behavior.
- [ ] Verify manual override still works.

## Phase 4: Attempt Evidence And Repeat Policy

- [x] Tighten `advance_after_success` args.
- [x] Track lightweight repeat progress.
- [x] Require 2 clear repeats before auto-advance.
- [x] Add third-repeat behavior for partial/unclear attempts.
- [x] Add structured advancement diagnostics.

## Phase 5: Conductor Diagnostics And Validation

- [x] Add conductor trace to diagnostics.
- [ ] Run fresh-session validation.
- [ ] Run wrong-attempt validation.
- [ ] Run two-repeat advancement validation.
- [x] Update affected specs.

## Phase 6: Startup Readiness And Guided Listening

- [x] Add browser voice-start readiness gate.
- [x] Add backend Realtime startup readiness guard.
- [x] Centralize concise Phonex startup copy.
- [x] Stop mapping all Realtime `response.done` events to `waiting_for_tap`.
- [x] Add post-invite transition to `listening_for_attempt`.
- [x] Keep `waiting_for_tap` limited to manual/voice-off states.
- [x] Add diagnostics for readiness and guided-listening transitions.
- [ ] Validate manual override compatibility.

## Phase 7: Continuous Agent And Conductor Actions

- [x] Add `wait_for_user` no-op tool and prompt rules for silence/background audio.
- [x] Stop using mixed speech + `model_current_activity` responses in the primary guided path.
- [x] Add sideband response context for post-speech conductor actions.
- [x] Dispatch app-audio modeling from the conductor after tutor audio stops.
- [x] Preserve continuous Realtime connection across app audio and waiting states.
- [x] Add diagnostics for scheduled/canceled/executed conductor actions.
- [ ] Validate startup, post-model invite, repeat advancement, and manual override compatibility.

## Milestone Acceptance

- [ ] New voice session starts without learner speech.
- [ ] Tutor names the target item.
- [ ] App audio completion triggers the invite.
- [ ] Tutor does not claim loaded audio is still loading.
- [ ] Tutor does not advance from one vague or incorrect attempt.
- [ ] Diagnostics explain the conductor path.
- [ ] Guided flow reaches `Listening` after the tutor invite without requiring a tap.
- [ ] Realtime remains continuously active and uses a no-op wait tool instead of filler speech for silence/background audio.
