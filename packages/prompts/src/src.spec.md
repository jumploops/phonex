# src

Source for prompt builders and provider session configuration.

## Files

### `index.ts`
- Purpose: Builds Realtime tutor instructions, function tool schemas, and Realtime session config.
- Key exports or entry points: `buildRealtimeTutorInstructions`, `buildRealtimeToolSchemas`, `buildRealtimeSessionConfig`, related input/config types. Tool schemas include current-state sync, current activity modeling, current step playback, attempt notes, hints, wait/no-op behavior, prototype advancement, and session end.
- Important dependencies: None.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: None.
- Important contracts: Prompts keep spoken tutor behavior bounded and identify the coach as Phonex; backend tools are required for lesson, UI, phonics playback, session, scoring, progression, or word-explorer decisions. Guided practice treats backend current state as authoritative, uses exact tool-provided startup copy when present, uses `learnerTarget.learnerPrompt` for learner-facing target speech, does not read `expectedAttemptCue` aloud when the prompt avoids it for stop consonants, uses `model_current_activity` to model sound sequences, waits for browser app-audio completion before saying exactly "Now it's your turn.", avoids learner-facing implementation/status filler such as "syncing" or "still loading," and uses `advance_after_success` as a prototype structured-attempt evidence tool before Milestone 6 scoring.

## TODOs / Technical Debt

- [ ] Revisit tutor instructions after scoring exists.
