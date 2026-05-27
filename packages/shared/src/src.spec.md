# src

Source files for shared API contracts.

## Files

### `api.ts`
- Purpose: Zod schemas and TypeScript types for Milestone 1 API payloads.
- Key exports or entry points: health, profile, session, and error schemas/types.
- Important dependencies: Zod.

### `index.ts`
- Purpose: Package barrel export.
- Key exports or entry points: exports from `api.ts`.
- Important dependencies: None.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: Zod.
- Internal dependencies: None.
- Important contracts: Dates are represented as ISO strings in API responses.

## TODOs / Technical Debt

- [ ] Add schema parsing on the web client if runtime client validation becomes useful.
