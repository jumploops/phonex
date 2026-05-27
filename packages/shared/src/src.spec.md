# src

Source files for shared API contracts.

## Files

### `api.ts`
- Purpose: Zod schemas and TypeScript types for local API payloads.
- Key exports or entry points: health, profile, session, activity, audio prewarm, Realtime call, UI patch, session event, tool event, and error schemas/types.
- Important dependencies: Zod, `phonics.ts`.

### `phonics.ts`
- Purpose: Zod schemas and TypeScript types for word plans, graphemes, blend steps, audio asset refs, activities, and activity debug state.
- Key exports or entry points: `WordPlanSchema`, `GraphemePlanSchema`, `BlendStepSchema`, `AudioAssetRefSchema`, `ActivitySchema`, related types.
- Important dependencies: Zod.

### `index.ts`
- Purpose: Package barrel export.
- Key exports or entry points: exports from `api.ts` and `phonics.ts`.
- Important dependencies: None.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: Zod.
- Internal dependencies: None.
- Important contracts: Dates are represented as ISO strings in API responses; shared activity payloads contain serialized word plans and available cached audio refs; UI patch payloads are explicit and session-scoped.

## TODOs / Technical Debt

- [ ] Add schema parsing on the web client if runtime client validation becomes useful.
