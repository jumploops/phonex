# Phase 5: Conductor Diagnostics And Validation

## Goal

Make the live guided loop debuggable by exposing the conductor decision trail and validating the full fixed flow.

## Scope

In scope:

- Add a copyable conductor trace to diagnostics.
- Log sideband response lifecycle decisions.
- Summarize tool result directives and learner-target fields.
- Summarize app-audio lifecycle events.
- Validate startup, modeling, invite, repeats, and advancement manually.
- Update current-state `*.spec.md` files for implemented changes.

Out of scope:

- No hidden model reasoning logs.
- No raw audio storage.
- No long-session compaction.

## Implementation Notes

Diagnostics should answer:

- What phase does the conductor think we are in?
- What target is the learner supposed to say?
- Are audio assets ready?
- Is app audio playing or done?
- Why was a Realtime response created or suppressed?
- What evidence did the tutor provide before advancement?
- How many repeats are complete?
- What next action is expected?

Do not try to expose model chain-of-thought. Only expose explicit app state, tool arguments/results, sideband events, and prompt-visible directives.

## Acceptance Criteria

- [ ] Diagnostics include conductor phase and next expected action.
- [ ] Diagnostics include learner target and repeat progress.
- [ ] Diagnostics include audio readiness and app-audio lifecycle.
- [ ] Diagnostics include sideband response create/suppress/cancel reasons.
- [ ] Diagnostics include structured advancement evidence.
- [ ] Manual validation checklist passes or remaining gaps are recorded.
- [ ] Affected `*.spec.md` files are updated with current implementation details.

## Dependencies

- Phases 1-4.
- Existing diagnostic panel and tool event persistence.
