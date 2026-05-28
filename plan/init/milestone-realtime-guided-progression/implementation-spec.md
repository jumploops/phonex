# Implementation Spec: Realtime Guided Progression

Last updated: 2026-05-27

## Context

This milestone reworks the Realtime tutor loop so one long-lived Realtime session can guide activity progression without getting stuck on stale words.

Related intent and debug docs:

- [`design/realtime-guided-progression.md`](../../../design/realtime-guided-progression.md)
- [`debug/milestone-05-5-realtime-stale-activity.md`](../../../debug/milestone-05-5-realtime-stale-activity.md)
- [`reference/openai-realtime-prompting.md`](../../../reference/openai-realtime-prompting.md)
- [`plan/init/milestone-06-reading-attempt-scoring/implementation-spec.md`](../milestone-06-reading-attempt-scoring/implementation-spec.md)

## Objective

Move from a stale-prone activity-specific Realtime tool loop to a backend-conducted practice state machine.

End state:

- One Realtime session stays alive for the practice session.
- Backend state is authoritative for current activity, phase, state revision, hints, and progression.
- Realtime uses current-state tools instead of old activity-specific tool arguments.
- Manual arrows are state-machine overrides that update backend/UI and inject fresh context into Realtime.
- A prototype `advance_after_success` tool lets the tutor move forward before Milestone 6 scoring exists.
- Diagnostics show enough tool/state metadata to confirm stale context is no longer driving the app.

## Non-Goals

- No new Realtime session per activity.
- No production-grade child scoring.
- No long-session compaction implementation.
- No broad adaptive lesson planning.
- No compatibility preservation for obsolete prototype tool names.

## Phase Breakdown

1. [Phase 0: Provider Contract And Preflight](./phase-0-provider-contract-and-preflight.md)
2. [Phase 1: Practice State Snapshot And Revision](./phase-1-practice-state-snapshot-and-revision.md)
3. [Phase 2: Current-State Tools And Stale Guards](./phase-2-current-state-tools-and-stale-guards.md)
4. [Phase 3: Override Handoff](./phase-3-override-handoff.md)
5. [Phase 4: Prompt And Tool Schema Rewrite](./phase-4-prompt-and-tool-schema-rewrite.md)
6. [Phase 5: Advance After Success](./phase-5-advance-after-success.md)
7. [Phase 6: Diagnostics, Validation, And Cleanup](./phase-6-diagnostics-validation-cleanup.md)

## Proposed Architecture

The backend becomes the practice conductor. Realtime is the voice coach.

The backend owns:

- active activity
- practice phase
- session-scoped `stateRevision`
- hint level for v0
- current-state tool validation
- deterministic UI patches
- progression after success

The Realtime tutor owns:

- short coaching speech
- deciding when to call the available current-state tools
- using recent history as background, not as current state

The browser owns:

- local rendering
- cached app audio playback
- tap/arrow override requests
- diagnostics display

## Core Contracts

### State Revision

`stateRevision` is session-scoped for v0.

It increments whenever authoritative practice state changes:

- active activity changes
- current phase changes
- hint level changes
- completion/advance happens
- manual override happens

### Current-State Tools

Current-state tools resolve the active activity server-side. They should not accept arbitrary `activityId` values.

If a legacy or stale tool call includes an old activity ID during the transition, the backend should not play/show the old activity. It should return the current state with `staleRequest: true`.

### Tool Result Envelope

Realtime tool results should use a stable envelope:

```json
{
  "ok": true,
  "stateRevision": 12,
  "currentState": {},
  "uiPatches": [],
  "coachDirective": "Use the current activity only.",
  "spokenPrompt": "Let's try this one.",
  "staleRequest": false
}
```

### Manual Override

Manual arrows are overrides. They are allowed, but they are not the normal progression loop.

After an override:

- backend updates state
- backend increments `stateRevision`
- browser receives a UI patch
- Realtime gets a current-state handoff
- old response cancellation/suppression is applied only after Phase 0 verifies the exact provider event contract

## Spec Files To Update

- [x] [`phonex.spec.md`](../../../phonex.spec.md)
- [x] [`plan/init/init.spec.md`](../init.spec.md)
- [x] [`drizzle/migrations/migrations.spec.md`](../../../drizzle/migrations/migrations.spec.md)
- [x] [`apps/server/src/src.spec.md`](../../../apps/server/src/src.spec.md)
- [x] [`apps/server/src/db/db.spec.md`](../../../apps/server/src/db/db.spec.md)
- [x] [`apps/server/src/services/services.spec.md`](../../../apps/server/src/services/services.spec.md)
- [x] [`packages/shared/src/src.spec.md`](../../../packages/shared/src/src.spec.md)
- [x] [`packages/prompts/src/src.spec.md`](../../../packages/prompts/src/src.spec.md)
- [x] [`apps/web/src/src.spec.md`](../../../apps/web/src/src.spec.md)

## Impacted Contracts

- [ ] Database schema: add session-scoped state revision and any minimal phase/hint fields needed for v0.
- [ ] Shared API/tool result schemas: add practice state snapshot and tool result envelope.
- [ ] Realtime tool schemas: replace stale-prone tools with current-state tools.
- [ ] Realtime prompt: rewrite around authoritative state, conversation flow, override handling, and completion.
- [ ] Sideband events: add override handoff and scoped response cancellation/suppression after provider-event verification.
- [ ] Browser diagnostics: expose stale-call and state-revision metadata.

## Risks And Mitigations

- Risk: `advance_after_success` lets the model advance too easily before scoring exists.
  - Mitigation: label it as a prototype heuristic, keep the tool backend-owned, and make diagnostics show each advancement reason.
- Risk: response cancellation event names drift from current Realtime behavior.
  - Mitigation: verify exact provider event contract in Phase 0 before implementation.
- Risk: adding too many tools increases model confusion.
  - Mitigation: keep tools current-state scoped, remove obsolete names, and use concise tool descriptions.
- Risk: state revision adds churn without preventing stale speech.
  - Mitigation: combine revision guards with explicit override handoff and diagnostics.

## Test Plan

- Unit/type checks for shared schemas and tool result envelopes.
- Server tests or focused integration checks for stale activity ID behavior.
- Manual Realtime scripts:
  - normal session start models the current activity
  - learner succeeds and tutor calls `advance_after_success`
  - manual next while tutor is talking does not return to old activity
  - stale old activity ID cannot play old content
  - tap/letter exploration does not permanently derail tutor state
  - unclear audio does not advance

## Rollout

Implement in phases. Each phase should leave the app runnable and update affected `*.spec.md` files.

Do not start Milestone 6 scoring until this milestone either passes validation or explicitly records remaining gaps.
