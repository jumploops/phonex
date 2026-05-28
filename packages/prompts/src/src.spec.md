# src

Source for prompt builders and provider session configuration.

## Files

### `index.ts`
- Purpose: Builds Realtime tutor instructions, function tool schemas, and Realtime session config.
- Key exports or entry points: `buildRealtimeTutorInstructions`, `buildRealtimeToolSchemas`, `buildRealtimeSessionConfig`, related input/config types. Tool schemas include current-state sync, attempt notes, hints, `wait_for_user` no-op behavior, prototype advancement, and session end. Current activity modeling and step playback are conductor-owned for the primary guided flow rather than exposed Realtime tools.
- Important dependencies: None.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: None.
- Important contracts: Prompts keep spoken tutor behavior bounded and identify the coach as Phonex; backend tools are required for lesson, UI, phonics playback, session, scoring, progression, or word-explorer decisions. Guided practice treats backend current state as authoritative, uses `learnerTarget.learnerPrompt` for learner-facing target speech, does not read `expectedAttemptCue` aloud when the prompt avoids it for stop consonants, waits for conductor-owned browser app-audio completion before saying exactly "Now it's your turn.", avoids learner-facing implementation/status filler such as "syncing" or "still loading," avoids spoken status preambles during structured lesson flow, never intentionally combines spoken guidance with tool calls in the same response, leaves a short pause between tutor speech and app audio, uses `wait_for_user` for silence/background/non-addressed audio instead of filler speech, and uses `advance_after_success` as a prototype structured-attempt evidence tool before Milestone 6 scoring.

## TODOs / Technical Debt

- [ ] Revisit tutor instructions after scoring exists.
