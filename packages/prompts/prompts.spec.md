# prompts

Prompt builders and provider session configuration helpers.

## Files

### `package.json`
- Purpose: Package manifest and exports.
- Key exports or entry points: `.`.
- Important dependencies: TypeScript.

### `tsconfig.json`
- Purpose: TypeScript build config for the prompts package.
- Key exports or entry points: emits `dist/`.
- Important dependencies: root `tsconfig.base.json`.

## Subfolders

### `src/` -> [`src.spec.md`](./src/src.spec.md)
- Purpose: Realtime tutor prompt and session config source.

## Dependencies / Contracts

- External dependencies: TypeScript.
- Internal dependencies: None.
- Important contracts: Prompt builders must not own product decisions; backend tools own lesson, UI patch, phonics playback, session, and scoring decisions.

## TODOs / Technical Debt

- [ ] Add structured word-plan generation prompts during the word explorer milestone.
