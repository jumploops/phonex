# Phase 3: Activity Navigation

## Goal

Add deterministic previous/next navigation with icon controls and backend-owned state.

## Scope

In scope:

- right-arrow next control
- left-arrow previous control
- backend previous activity endpoint or navigation endpoint
- UI patch behavior for previous/next
- debug visibility for navigation direction and sequence index

Out of scope:

- adaptive progression
- scoring-driven advancement
- mastery rollback

## Decisions

- Previous navigation should be history-aware.
- If the previous activity row exists, revisit that row so future student success/failure state, cached sound refs, and debug history can remain attached.
- If no matching historical row exists, create or restore an activity explicitly and mark that fallback in debug state.

## Implementation Notes

Current progression is advance-oriented. Before adding attempts in Milestone 6, define how navigation affects activity history.

Potential approaches considered:

- create a new active activity for the requested sequence index and mark the old active row as skipped/completed
- reactivate a historical activity row
- keep one active activity row and update its sequence index/word plan

For simple robustness, prefer an explicit navigation service over putting previous-specific logic directly in route handlers. The initial implementation should likely reactivate or revisit historical rows where possible, because Milestone 6 attempt records will need to know what happened on that activity.

## Acceptance Criteria

- [ ] Previous and next are represented by arrow controls.
- [ ] Backend owns both navigation directions.
- [ ] Navigating back from the first item wraps or disables according to the documented decision.
- [ ] Debug panel shows current sequence and last navigation action.
- [ ] Debug state distinguishes historical revisit from newly created fallback activity.
- [ ] Realtime sideband context is updated after manual previous/next navigation.

## Dependencies

- Existing deterministic seed sequence.
- Milestone 5 sideband activity context update.

## Open Questions

- Should previous wrap from the first item to the last item, or be disabled?
- Should a revisited activity become the single active row, or can the UI point at historical rows while preserving a separate active session cursor?
- Which future attempt fields need to be considered before finalizing the revisit semantics in Milestone 6?
