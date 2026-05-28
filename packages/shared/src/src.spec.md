# src

Source files for shared API contracts.

## Files

### `api.ts`
- Purpose: Zod schemas and TypeScript types for local API payloads.
- Key exports or entry points: health, profile, session, practice state snapshot, learner target, conductor phase, next expected action including `wait_for_user`, audio readiness, app-audio lifecycle event, Realtime tool result envelope, activity, audio prewarm, Realtime call, practice turn-state, UI patch, session event, tool event, and error schemas/types.
- Important dependencies: Zod, `phonics.ts`.

### `phonics.ts`
- Purpose: Zod schemas and TypeScript types for word plans, graphemes, blend steps, audio asset refs, activities, and activity debug state.
- Key exports or entry points: `WordPlanSchema`, `GraphemePlanSchema`, `BlendStepSchema`, `AudioAssetRefSchema`, `ActivitySchema`, `ActivityNavigationDebugSchema`, related types.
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
- Important contracts: Dates are represented as ISO strings in API responses; session payloads include `stateRevision`; shared activity payloads contain serialized word plans, navigation debug state, and available cached audio refs; practice state snapshots identify the authoritative current activity, learner-facing target, conductor phase, audio readiness, and next expected action for Realtime; `wait_for_user` represents a no-op continuous-agent wait state for silence/background/non-addressed audio; app-audio lifecycle events are session/activity scoped and report browser-owned playback state; UI patch payloads are explicit, session-scoped, and may carry state revision metadata.

## TODOs / Technical Debt

- [ ] Add schema parsing on the web client if runtime client validation becomes useful.
