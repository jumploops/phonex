# milestone-realtime-guided-progression

Implementation plan for rearchitecting Realtime into a backend-conducted guided progression loop.

## Files

### `implementation-spec.md`
- Purpose: Milestone objective, architecture, contracts, phase breakdown, risks, and rollout.
- Key exports or entry points: proposed backend conductor architecture, state revision contract, current-state tool contract, and validation strategy.
- Important dependencies: `design/realtime-guided-progression.md`, Realtime sideband/tool implementation, shared API schemas.

### `phase-0-provider-contract-and-preflight.md`
- Purpose: Provider-event verification before implementing response cancellation or override handoff.
- Key exports or entry points: event contract questions and acceptance criteria.
- Important dependencies: OpenAI Realtime provider docs or saved current references.

### `phase-1-practice-state-snapshot-and-revision.md`
- Purpose: Session-scoped state revision and current practice snapshot contract.
- Key exports or entry points: schema, migration, and serializer acceptance criteria.
- Important dependencies: practice session and activity services.

### `phase-2-current-state-tools-and-stale-guards.md`
- Purpose: Current-state tool replacement and stale activity guard plan.
- Key exports or entry points: tool list, stale behavior, and acceptance criteria.
- Important dependencies: Realtime tool dispatcher and tool event persistence.

### `phase-3-override-handoff.md`
- Purpose: Manual previous/next override handoff into Realtime without restarting the call.
- Key exports or entry points: override flow and cancellation/suppression dependencies.
- Important dependencies: sideband, session events, activity navigation routes.

### `phase-4-prompt-and-tool-schema-rewrite.md`
- Purpose: Prompt and tool schema rewrite around authoritative backend state.
- Key exports or entry points: prompt sections, current-state rules, and acceptance criteria.
- Important dependencies: prompt builders and Realtime tool schemas.

### `phase-5-advance-after-success.md`
- Purpose: Prototype model-judged advancement before Milestone 6 scoring.
- Key exports or entry points: `advance_after_success` input, backend behavior, and acceptance criteria.
- Important dependencies: activity advancement service and state revision helpers.

### `phase-6-diagnostics-validation-cleanup.md`
- Purpose: Diagnostic metadata, manual validation scripts, and obsolete tool cleanup.
- Key exports or entry points: validation scripts and cleanup checklist.
- Important dependencies: diagnostic sidepanel, tool events, and specs.

### `progress-checklist.md`
- Purpose: Local execution tracker for this milestone.
- Key exports or entry points: phase checklists and milestone acceptance checklist.
- Important dependencies: phase docs in this folder.

### `validation-checklist.md`
- Purpose: Manual validation scripts for Realtime guided progression.
- Key exports or entry points: guided progression, override, stale guard, and exploration scripts.
- Important dependencies: implemented milestone behavior.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: OpenAI Realtime provider event contract for response cancellation/suppression.
- Internal dependencies: design and debug docs, server Realtime sideband/tools, shared API schemas, browser diagnostics.
- Important contracts: This folder is an intent plan. Current-state specs must be updated when implementation changes land.

## TODOs / Technical Debt

- [ ] Complete manual Realtime validation and record any remaining cancellation or compaction follow-ups before Milestone 6.
