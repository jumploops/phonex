# design

Design notes that capture problem framing, alternatives, tradeoffs, and chosen architecture before non-trivial implementation changes.

## Files

### `realtime-guided-progression.md`
- Purpose: Defines the target Realtime agent architecture for guided activity progression without restarting the Realtime session per activity.
- Key exports or entry points: design goals, OpenAI Realtime prompting takeaways, proposed state machine, tool contract, override handoff, stale-context prevention, and phased rollout.
- Important dependencies: `reference/openai-realtime-prompting.md`, `debug/milestone-05-5-realtime-stale-activity.md`, `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `packages/prompts/src/index.ts`, `packages/shared/src/api.ts`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: OpenAI Realtime API behavior as captured in local reference docs.
- Internal dependencies: Reference docs, debug notes, milestone plans, server Realtime tools, prompt builders, shared API contracts, and browser UI patch handling.
- Important contracts: Design docs explain intent and tradeoffs; they do not replace current-state `*.spec.md` files.

## TODOs / Technical Debt

- [ ] Convert accepted Realtime guided progression decisions into phased plan docs before implementation.
