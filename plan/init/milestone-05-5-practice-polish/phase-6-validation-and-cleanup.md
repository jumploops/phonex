# Phase 6: Validation And Cleanup

## Goal

Confirm the polished practice loop is coherent before Milestones 6 and 7 build on it.

## Scope

In scope:

- adult UX smoke test
- audio quality review checklist
- Realtime guided-flow review
- debug-state review
- removal of replaced slider/button dead code
- specs/docs updates

Out of scope:

- scoring validation
- word explorer validation
- child testing

## Implementation Notes

This phase should validate the flow with Realtime off and on:

1. Start practice.
2. Hear/tap a letter or grapheme.
3. Hear/tap each blend step.
4. Move next and previous.
5. Start Realtime.
6. Let the coach model one activity first.
7. Let the student copy or tap through the sounds.
8. Confirm child-triggered app audio has predictable priority over tutor speech.

Keep failures concrete. If a remaining issue depends on scoring or word explorer, record it as a follow-up instead of patching around it here.

## Acceptance Criteria

- [ ] Realtime-off flow is understandable and tap-first.
- [ ] Realtime-on flow gives one clear next action at a time.
- [ ] Realtime-on flow models first and asks the student to copy second.
- [ ] Child-triggered sound playback does not leave the tutor in a broken or confusing state.
- [ ] Audio review passes for the required seed-word sample set.
- [ ] Previous/next behavior is documented and debug-visible.
- [ ] Removed slider/button code does not leave unused state or dead paths.
- [ ] Affected `*.spec.md` files are current.
- [ ] Open questions are resolved or explicitly carried into Milestone 6/7.

## Dependencies

- Phases 1-5.

## Open Questions

- What is the minimum demo script that must pass before scoring starts?
- Which remaining polish items are acceptable to defer until after Milestone 6 evidence?
