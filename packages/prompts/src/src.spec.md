# src

Source for prompt builders and provider session configuration.

## Files

### `index.ts`
- Purpose: Builds Realtime tutor instructions, function tool schemas, and Realtime session config.
- Key exports or entry points: `buildRealtimeTutorInstructions`, `buildRealtimeToolSchemas`, `buildRealtimeSessionConfig`, related input/config types.
- Important dependencies: None.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: None.
- Important contracts: Prompts keep spoken tutor behavior bounded and require backend tools for lesson, UI, phonics playback, session, scoring, progression, or word-explorer decisions.

## TODOs / Technical Debt

- [ ] Revisit tutor instructions after scoring exists.
