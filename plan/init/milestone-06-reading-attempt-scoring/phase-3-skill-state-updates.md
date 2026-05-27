# Phase 3: Skill State Updates

## Goal

Track simple skill progress without overclaiming mastery.

## Scope

In scope:

- `skill_states` table.
- update policy from attempt outcomes.
- skill exposure tracking by word plan.
- debug display of skill counters.

Out of scope:

- full adaptive curriculum.
- parent-facing progress reports.
- long-term analytics.

## Implementation Notes

Baseline scoring:

```text
correct independent: +2
correct after hint:  +1
close or uncertain:   0
incorrect:           -1
```

A skill can be `mastered` only when all are true:

```text
mastery_score >= 6
correct_independent_count >= 3
exposure_count >= 4
practiced across at least 3 words
```

If tracking distinct practiced words adds too much schema weight, keep status below `mastered` and add a documented follow-up before claiming mastery.

## Acceptance Criteria

- Attempts update relevant skills from the activity word plan.
- Debug dashboard shows status and counters.
- One successful attempt cannot mark a skill mastered.
- Existing progression can read skill state without failing.

## Dependencies

- Phase 2 `score_attempt` tool.

## Unknowns To Revisit

- Exact mastery thresholds after adult testing.
- Whether skill-word history deserves its own table before v0 demo.
