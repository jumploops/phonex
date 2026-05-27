# prompts

Placeholder package for Realtime and structured-output prompt builders.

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
- Purpose: Prompt source placeholder.

## Dependencies / Contracts

- External dependencies: TypeScript.
- Internal dependencies: None yet.
- Important contracts: Prompt builders must not own product decisions; backend tools own lesson and scoring decisions.

## TODOs / Technical Debt

- [ ] Add Realtime tutor prompt builders in Milestone 4.
