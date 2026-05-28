# Phase 6: Diagnostics, Validation, And Cleanup

## Goal

Validate that Realtime-guided progression works, stale context is diagnosable, and obsolete prototype paths are removed.

## Scope

In scope:

- diagnostic sidepanel updates
- tool event metadata updates
- manual validation scripts
- cleanup of obsolete tool names and stale docs
- spec updates

Out of scope:

- Milestone 6 scoring tables
- long-session compaction
- production monitoring

## Implementation Notes

Diagnostics should show:

- requested activity ID, if any
- resolved current activity ID
- current word
- state revision before/after tool call
- stale request flag
- override direction and timestamp
- sideband handoff sent yes/no
- advancement reason for `advance_after_success`

Validation scripts:

1. Normal guided flow from `m` to `a`.
2. Manual next while tutor is speaking.
3. Manual previous after several activities.
4. Simulated stale activity ID tool call.
5. Learner taps grapheme/step while tutor is active.
6. Unclear audio or silence.
7. Repeated `advance_after_success` calls for the same revision.

Cleanup:

- remove obsolete `get_next_activity` references
- remove obsolete activity-ID tool paths unless explicitly retained for review/debug
- update all affected specs
- document remaining known gaps before Milestone 6

## Acceptance Criteria

- [x] Diagnostic sidepanel exposes revision and stale-request metadata.
- [x] Tool events persist enough metadata to debug stale behavior.
- [ ] Manual validation scripts pass or have documented follow-up bugs.
- [x] Obsolete tool names are removed from prompt/tool list.
- [x] Specs match implemented code.
- [ ] Remaining Realtime cancellation/compaction questions are documented.

## Dependencies

- Phases 1 through 5.

## Open Questions

- Which diagnostics should remain after the prototype stabilizes?
- Should validation scripts become automated tests once the Realtime API path is stable?
