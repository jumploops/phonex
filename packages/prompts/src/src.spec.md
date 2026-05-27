# src

Source for prompt builders and provider session configuration.

## Files

### `index.ts`
- Purpose: Builds Realtime tutor instructions and Realtime session config.
- Key exports or entry points: `buildRealtimeTutorInstructions`, `buildRealtimeSessionConfig`, related input/config types.
- Important dependencies: None.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: None.
- Important contracts: Prompts keep spoken tutor behavior bounded and do not make lesson, scoring, progression, or word-explorer decisions.

## TODOs / Technical Debt

- [ ] Revisit tutor instructions after sideband tools and scoring exist.
