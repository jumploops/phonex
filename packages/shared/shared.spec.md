# shared

Shared API schemas and TypeScript types for app-server contracts.

## Files

### `package.json`
- Purpose: Package manifest and exports.
- Key exports or entry points: `.`, `./api`, `./phonics`.
- Important dependencies: Zod.

### `tsconfig.json`
- Purpose: TypeScript build config for shared source.
- Key exports or entry points: emits `dist/`.
- Important dependencies: root `tsconfig.base.json`.

## Subfolders

### `src/` -> [`src.spec.md`](./src/src.spec.md)
- Purpose: Shared source files.

## Dependencies / Contracts

- External dependencies: Zod.
- Internal dependencies: None.
- Important contracts: Shared types must describe serialized API payloads, not raw database rows.

## TODOs / Technical Debt

- [ ] Add Realtime and scoring schemas in later milestones.
