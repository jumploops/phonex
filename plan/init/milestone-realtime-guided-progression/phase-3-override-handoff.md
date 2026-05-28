# Phase 3: Override Handoff

## Goal

Make manual previous/next controls explicit state-machine overrides that update Realtime context without restarting the Realtime session.

## Scope

In scope:

- increment state revision on manual navigation
- publish current-state UI patch after navigation
- send sideband `session.update` with authoritative current state
- inject a Realtime handoff item or response after override
- implement response cancellation/suppression according to Phase 0 findings
- make override metadata visible in diagnostics

Out of scope:

- changing activity navigation semantics beyond the current previous/next behavior
- scoring-driven advancement
- long-session compaction

## Implementation Notes

Override flow:

1. Browser calls previous/next route.
2. Server updates active activity.
3. Server increments session `stateRevision`.
4. Server publishes `show_activity` with current state metadata.
5. Server sends `session.update` with:
   - current activity word
   - current activity ID
   - state revision
   - phase
   - next safe step
   - small background history note
6. Server injects an override handoff into Realtime:
   - "The tester overrode the activity. The current item is now X. Use current-state tools only."
7. If supported and safe, server cancels active old response.

The handoff must not depend on the model inferring state from `session.update` alone.

## Acceptance Criteria

- [x] Manual next/previous increments state revision.
- [x] Browser UI changes to the override activity.
- [x] Realtime receives a current-state handoff without starting a new call.
- [x] Old tutor response is canceled or locally suppressed according to Phase 0 decision.
- [x] Next tutor tool call uses current-state tools.
- [x] Override diagnostics show direction, revision, current word, and handoff status.

## Dependencies

- Phase 0 provider event contract.
- Phase 1 state revision.
- Phase 2 current-state tool contract.

## Open Questions

- Should tap-to-explore controls also inject Realtime handoff, or only update local diagnostics for now?
- Should manual previous be treated as review mode in a later milestone?
