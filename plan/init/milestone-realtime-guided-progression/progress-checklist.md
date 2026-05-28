# Progress Checklist: Realtime Guided Progression

Last updated: 2026-05-27

## Phase 0: Provider Contract And Preflight

- [x] Verify response cancellation/suppression event contract.
- [x] Document selected override handoff event payloads.
- [x] Choose fallback behavior if cancellation is unavailable.

## Phase 1: Practice State Snapshot And Revision

- [x] Add session-scoped `stateRevision`.
- [x] Add current state snapshot schema/type.
- [x] Add tool result envelope schema/type.
- [x] Add backend snapshot/revision helpers.
- [x] Update specs.

## Phase 2: Current-State Tools And Stale Guards

- [x] Add `get_current_activity`.
- [x] Add `model_current_activity`.
- [x] Add `play_current_step`.
- [x] Add active activity guards.
- [x] Remove `get_next_activity` from prompt/tool list.
- [x] Persist stale request metadata.

## Phase 3: Override Handoff

- [x] Increment revision on manual navigation.
- [x] Send sideband current-state `session.update`.
- [x] Inject override handoff.
- [x] Implement cancellation/suppression fallback.
- [x] Expose override diagnostics.

## Phase 4: Prompt And Tool Schema Rewrite

- [x] Rewrite prompt around authoritative state.
- [x] Add explicit conversation flow and exit criteria.
- [x] Add stale request recovery instructions.
- [x] Add wait/no-op behavior.
- [x] Verify prompt and tool list align.

## Phase 5: Advance After Success

- [x] Add `advance_after_success` schema.
- [x] Add backend handler.
- [x] Mark current activity complete and activate next.
- [x] Return new state envelope.
- [x] Add prototype advancement diagnostics.

## Phase 6: Diagnostics, Validation, And Cleanup

- [x] Update diagnostic sidepanel metadata.
- [ ] Run manual validation scripts.
- [x] Remove obsolete tool paths.
- [x] Update all affected specs.
- [ ] Record remaining gaps before Milestone 6.

## Milestone Acceptance

- [ ] One Realtime session can guide multiple activities.
- [ ] Manual arrows no longer leave tutor stuck on stale activity.
- [ ] Stale activity IDs cannot play/show old content.
- [x] Tutor can advance after success through backend tool.
- [x] Diagnostic payload explains current state, revisions, and stale requests.
