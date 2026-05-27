# Phase 4: Feedback and Advancement Loop

## Goal

Complete the basic read, score, feedback, hint, and advance cycle.

## Scope

In scope:

- backend next-action policy.
- hint-level tracking.
- UI patch for attempt result.
- advancement after success.
- retry or hint after uncertain, close, or incorrect outcomes.
- prompt updates for brief feedback.

Out of scope:

- rich adaptive lesson planning.
- gamified rewards.
- long adult review summaries.

## Implementation Notes

Result policy:

```text
correct_independent -> brief success, advance
correct_with_hint   -> brief success, maybe advance
close               -> first-sound or blend hint, retry
incorrect           -> first-sound hint, retry
uncertain           -> ask for one retry, then guided help
```

Keep the spoken feedback short. The tool result can provide exact suggested wording to reduce prompt drift.

## Acceptance Criteria

- Correct attempt moves to the next activity.
- Close or incorrect attempt does not immediately reveal the full answer unless hint level requires it.
- Unclear audio gets one retry before guided help.
- Attempt result and next activity are visible in debug state.

## Dependencies

- Phase 3 skill updates.

## Unknowns To Revisit

- Whether the app should advance after `correct_with_hint` or require independent read for some activities.
- Whether hints need their own table or can live on attempts/activity state for v0.
