# milestone-live-gaps

Implementation plan for fixing live guided-progression gaps before Milestone 6 scoring.

## Files

### `implementation-spec.md`
- Purpose: Milestone objective, contracts, phase breakdown, risks, and rollout for making the Realtime guided loop understandable and inspectable.
- Key exports or entry points: learner-facing target contract, audio readiness contract, post-model handoff, structured attempt evidence, repeat policy, and validation strategy.
- Important dependencies: `debug/milestone-realtime-guided-progression-live-gaps.md`, guided progression milestone docs, Realtime sideband/tool implementation, shared API schemas, browser diagnostics.

### `phase-0-baseline-trace-and-contract-check.md`
- Purpose: Baseline trace and event-contract check before behavior changes.
- Key exports or entry points: trace requirements for startup, audio readiness, app-audio completion, and sideband response lifecycle.
- Important dependencies: existing diagnostics, Realtime provider/client events.

### `phase-1-learner-facing-state-contract.md`
- Purpose: Learner-facing state fields so the tutor can name the exact target.
- Key exports or entry points: conceptual `learnerTarget` shape and v0 generation rules.
- Important dependencies: word plans, audio render targets, shared API schemas.

### `phase-2-audio-readiness-and-post-model-handoff.md`
- Purpose: Explicit audio readiness and browser-to-backend app-audio completion handoff.
- Key exports or entry points: `started`/`completed`/`failed` lifecycle events and post-model invite behavior.
- Important dependencies: UI patches, browser playback code, sideband response creation.

### `phase-3-startup-and-prompt-flow.md`
- Purpose: Fresh-session startup and prompt flow so the tutor starts clearly without learner speech.
- Key exports or entry points: target startup flow and unacceptable loading/generic wording.
- Important dependencies: prompt builder, sideband start response, learner target fields, app-audio handoff.

### `phase-4-attempt-evidence-and-repeat-policy.md`
- Purpose: Structured attempt evidence and lightweight 2-3 repeat policy before Milestone 6 scoring.
- Key exports or entry points: prototype evidence shape, repeat-count rules, and advancement acceptance criteria.
- Important dependencies: `advance_after_success`, learner target fields, future scoring milestone.

### `phase-5-conductor-diagnostics-and-validation.md`
- Purpose: Conductor trace diagnostics and manual validation.
- Key exports or entry points: required diagnostic questions and acceptance criteria.
- Important dependencies: diagnostic panel, tool events, sideband debug events.

### `phase-6-startup-readiness-and-guided-listening.md`
- Purpose: Follow-up phase for gating Realtime startup, narrowing legacy `waiting_for_tap` usage, centralizing concise Phonex intro copy, and making the post-invite UI transition to `listening_for_attempt`.
- Key exports or entry points: guided-flow turn-state contract, readiness gate requirements, startup copy contract, post-invite sideband patch proposal, diagnostics, acceptance criteria, and open edge cases.
- Important dependencies: `debug/realtime-startup-listening-state.md`, browser Realtime client/state handling, server sideband response lifecycle, app-audio lifecycle events, prompt startup copy, learner target fields.

### `phase-7-continuous-agent-and-conductor-actions.md`
- Purpose: Follow-up phase for keeping Realtime continuously active while moving app-audio actions to deterministic sideband conductor transitions and adding a no-op wait tool for silence/background audio.
- Key exports or entry points: speech/app-action split, `wait_for_user` contract, conductor response context proposal, startup and advancement target flows, diagnostics, acceptance criteria, and open architecture questions.
- Important dependencies: `debug/realtime-mixed-response-tool-output-failure.md`, `debug/realtime-advance-overlap-tool-errors.md`, `reference/openai-realtime-prompting.md`, server sideband response lifecycle, Realtime tool schemas, app-audio lifecycle events.

### `progress-checklist.md`
- Purpose: Local execution tracker for this milestone.
- Key exports or entry points: phase and milestone acceptance checklist.
- Important dependencies: phase docs in this folder.

### `validation-checklist.md`
- Purpose: Manual validation scripts for live guided-progression gaps.
- Key exports or entry points: startup, model/invite, audio-loaded, wrong-attempt, repeat, and override scripts.
- Important dependencies: implemented milestone behavior.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: OpenAI Realtime provider event behavior for sideband response creation/cancellation.
- Internal dependencies: debug docs, guided progression docs, server Realtime sideband/tools, shared API schemas, browser diagnostics.
- Important contracts: This folder is an intent plan. Current-state specs must be updated when implementation changes land.

## TODOs / Technical Debt

- [ ] Revisit repeat policy during Milestone 6 and replace prototype evidence with persisted scoring/attempt records.
