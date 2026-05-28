# Phase 1: Practice State Snapshot And Revision

## Goal

Create the backend/shared state contract that all Realtime tools will use as the authoritative current state.

## Scope

In scope:

- session-scoped `stateRevision`
- shared practice state snapshot schema/type
- shared tool result envelope schema/type
- backend helper to build current state snapshots
- minimal phase/hint fields needed for v0, if not already represented cleanly
- migrations and serializers

Out of scope:

- replacing existing tools
- Realtime prompt rewrite
- scoring attempts

## Implementation Notes

Use the practice session as the v0 home for `stateRevision`, because the revision guards the single session-level practice conductor.

Likely schema changes:

- add `state_revision integer not null default 0` to `practice_sessions`
- optionally add minimal fields for `current_phase` or `hint_level` only if current `activities.phase` is insufficient

Add service helpers:

```text
getPracticeStateSnapshot(sessionId)
incrementPracticeStateRevision(sessionId)
serializePracticeStateSnapshot(...)
```

Snapshot should include:

- session ID
- state revision
- current active activity ID
- word/display label
- sequence index
- activity phase
- active step label when known
- hint level, initially `0` if not yet tracked
- small recent history list
- next expected action

Keep recent history compact. Do not implement compaction yet.

## Acceptance Criteria

- [x] Database migration adds session-scoped state revision.
- [x] Current-state snapshot can be built for an active session.
- [x] Snapshot is available to Realtime tool results.
- [x] Revision increments when active activity changes.
- [x] Existing session/activity endpoints still serialize correctly.
- [x] Specs for database, server services, and shared contracts are updated.

## Dependencies

- Existing practice session and activity services.
- Shared API package.

## Open Questions

- Can `activities.phase` carry all v0 phase semantics, or do we need a session-level practice phase?
- Should hint level live on activity for v0, or remain derived until Milestone 6 attempts exist?
