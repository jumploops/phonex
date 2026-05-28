# Phase 4: Attempt Evidence And Repeat Policy

## Goal

Prevent premature auto-advance by requiring structured evidence and 2-3 learner repeats before moving on.

## Scope

In scope:

- Tighten `advance_after_success` arguments.
- Require structured prototype evidence for each model-judged attempt.
- Track lightweight repeat progress for the current activity.
- Advance only after the learner has completed the required repeat count.
- Keep all language prototype-safe and avoid mastery claims.

Out of scope:

- No full attempt table or scoring policy unless Milestone 6 is pulled forward.
- No skill-state updates.
- No production pronunciation scoring.

## Implementation Notes

The student should repeat the target sound 2-3 times until ready to move on.

Simple pre-Milestone 6 policy:

- target repeat count defaults to 2
- a clear matching attempt increments repeat progress
- a partial or unclear attempt does not advance and may trigger a third repeat
- wrong target does not advance
- the tutor asks for the next repeat with short wording

Suggested evidence shape:

```ts
{
  "expected": "mmm",
  "heard": "mmm",
  "confidenceLabel": "clear",
  "matchedExpected": true,
  "repeatNumber": 1
}
```

This is not final scoring. Milestone 6 should replace this with persisted attempts, scoring policy, and skill-state changes.

## Acceptance Criteria

- [ ] `advance_after_success` requires structured evidence, not only `reason`.
- [ ] One clear repeat does not auto-advance when repeat target is 2.
- [ ] Two clear matching repeats can advance.
- [ ] Partial or unclear attempts ask for another try instead of advancing.
- [ ] Diagnostics show expected, heard, confidence label, match, repeat count, and advancement decision.
- [ ] Tutor wording avoids mastery or assessment claims.

## Dependencies

- Phase 1 learner target fields.
- Existing prototype advancement tool.
- Future Milestone 6 scoring plan.
