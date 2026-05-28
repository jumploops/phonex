# Phase 5: Advance After Success

## Goal

Add a simple pre-Milestone 6 progression tool that lets the Realtime tutor advance after it believes the learner completed the current item.

## Scope

In scope:

- `advance_after_success` tool schema
- backend handler
- state revision increment
- current activity completion
- next activity activation
- UI patch for new activity
- tool result that tells tutor to model the new activity
- diagnostic reason metadata

Out of scope:

- persisted attempt scoring
- mastery updates
- pronunciation accuracy claims
- adaptive progression

## Implementation Notes

This is a prototype heuristic. The tool should make that visible in debug output.

Tool input should stay small:

```json
{
  "stateRevision": 12,
  "reason": "learner copied the sound clearly"
}
```

The backend should:

- verify session and current active activity
- reject or refresh stale revision
- mark the current activity completed
- create/activate next deterministic activity
- increment revision
- publish `show_activity`
- return the new current state envelope

The tutor should not say the learner mastered a skill. It can say a brief success line and then model the next item.

## Acceptance Criteria

- [x] Tutor can call `advance_after_success` after a successful learner attempt.
- [x] Backend advances to the next deterministic activity.
- [x] UI receives the new current activity.
- [x] Realtime stays in the same session.
- [x] Tool result instructs tutor to model the new activity.
- [x] Debug output clearly labels advancement as prototype/model-judged.
- [x] Stale revision on `advance_after_success` returns current state without advancing.

## Dependencies

- Phase 1 state revision.
- Phase 2 tool result envelope.
- Phase 4 prompt rules.

## Open Questions

- Should `advance_after_success` require a short reason string, an outcome enum, or both?
- Should repeated `advance_after_success` calls be idempotent for the same revision?
