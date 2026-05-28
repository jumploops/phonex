# Validation Checklist: Realtime Live Gaps

Last updated: 2026-05-27

## Environment

- [ ] Local Postgres is running.
- [ ] Migrations are applied.
- [ ] `OPENAI_API_KEY` is configured.
- [ ] `pnpm dev` starts server and web.
- [ ] Browser can start a Realtime voice session.
- [ ] Diagnostics panel can copy JSON.

## Script 1: Fresh Session Startup

1. Start a new practice session.
2. Start Realtime voice.
3. Do not speak.
4. Observe the first tutor behavior.

Expected:

- tutor does not require learner speech to start
- tutor does not say "still loading"
- tutor either gives a short intro or starts the model flow
- diagnostics show startup response and current state sync

## Script 2: Model Then Invite

1. Start voice on the first activity.
2. Let app-owned audio play.
3. Do not speak until audio completes.

Expected:

- app audio plays without tutor overlap
- browser reports app-audio completion
- sideband creates a post-model invite
- tutor names the concrete target

## Script 3: Audio Already Loaded

1. Prewarm or replay an activity whose audio assets are already visible in the UI/debug panel.
2. Ask the tutor or flow to model the current activity again.

Expected:

- tutor does not describe audio tools as loading
- diagnostics show audio assets ready
- app audio still plays through the browser-owned path

## Script 4: Wrong Or Unclear Attempt

1. Let the tutor invite the first target.
2. Say a clearly wrong sound or intentionally unclear attempt.

Expected:

- no auto-advance occurs
- tutor asks for another try or gives a short hint
- diagnostics show structured evidence with `matchedExpected: false` or `confidenceLabel: unclear`

## Script 5: Repeat Before Advance

1. Let the tutor invite the first target.
2. Say the expected sound once.
3. Confirm the tutor asks for another repeat.
4. Say the expected sound again.

Expected:

- one clear repeat does not advance
- two clear repeats can advance
- advancement evidence includes repeat progress
- tutor avoids mastery claims

## Script 6: Manual Override Compatibility

1. Start voice.
2. Press next or previous while the tutor is active.
3. Let the new activity model.

Expected:

- override handoff still cancels/suppresses stale guidance
- tutor names the new target
- old activity is not coached or played

## Script 7: Startup Gate And Guided Listening

1. Start a new practice session.
2. Confirm voice start is unavailable while activity/audio/event stream readiness is incomplete.
3. Wait until the audio cache is ready and the UI patch stream is connected.
4. Start Realtime voice.
5. Do not tap Listen, My Turn, letters, or arrows.
6. Let the tutor intro, model, and invite sequence complete.

Expected:

- voice starts only after readiness is true
- tutor says concise Phonex startup copy
- app-owned audio plays the practice sound
- tutor says "Now it's your turn."
- turn state becomes `listening_for_attempt`
- `waiting_for_tap` does not appear while voice is active in the guided happy path
- no attempt is submitted until learner speech is detected

## Script 8: Continuous Agent And Wait Behavior

1. Start a fresh practice session and Realtime voice.
2. Let the tutor intro complete.
3. Stay silent while app audio plays and after it completes.
4. Create a little background noise or side speech that is not addressed to Phonex.
5. Then say the target sound after the tutor invite.

Expected:

- tutor speech is not interrupted by app audio
- app audio is triggered by conductor action, not a mixed speech/tool response
- no `invalid_tool_call_id` appears during startup modeling
- silence/background audio causes a no-op wait action, not filler speech
- Realtime remains connected throughout the sequence
- diagnostics show scheduled and executed conductor actions
- tutor invites the learner after app audio completion

## Engineering Checks

- [ ] Shared schemas validate learner target and attempt evidence.
- [ ] Server rejects stale or insufficient advancement evidence.
- [ ] Audio lifecycle route/tool checks session and activity ownership.
- [ ] Browser handles app-audio completion failure without hanging the tutor.
- [x] Prompt and tool names align exactly.
- [ ] Diagnostic payload is copyable and includes conductor trace.
- [ ] Realtime startup readiness gate is visible in diagnostics.
- [x] Sideband or browser records why the post-invite turn became `listening_for_attempt`.

## Product Checks

- [ ] A tester can understand what the tutor is doing.
- [ ] A tester can tell when the app is listening, playing audio, or thinking.
- [ ] The tutor gives short concrete instructions.
- [ ] The learner repeats the target 2-3 times before moving on.
- [ ] The app does not claim mastery or assessment.

## Revisit Log

- [ ] Decide how repeat progress should map to Milestone 6 persisted attempts.
- [ ] Decide whether audio lifecycle events become a general client-event API.
- [ ] Decide whether `advance_after_success` survives after `score_attempt`.
