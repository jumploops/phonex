# debug

Bug investigation notes for reproductions, evidence, hypotheses, and proposed fixes before implementation changes.

## Files

### `milestone-04-realtime-next-audio.md`
- Purpose: Documents the Milestone 4 investigation for stale Realtime word context after `Next` and missing final `sat` playback.
- Key exports or entry points: Observed behavior, implementation evidence, top hypotheses, diagnostics, and proposed fix paths.
- Important dependencies: `apps/web/src/App.tsx`, `apps/web/src/realtimeClient.ts`, `apps/server/src/services/realtime.ts`, `apps/server/src/services/audio.ts`, `apps/server/src/services/activities.ts`, `packages/phonics/src/index.ts`, Milestone 5 sideband plans.

## Subfolders

None.

## Dependencies / Contracts

- External dependencies: None directly.
- Internal dependencies: Debug notes should link back to implementation files, specs, and milestone plans that explain the affected behavior.
- Important contracts: Debug docs capture current investigation state before code changes; they are not current-state implementation specs.

## TODOs / Technical Debt

- [ ] Add follow-up debug notes when Milestone 5 sideband tooling changes the Realtime context path.
