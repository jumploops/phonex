# Milestone 6 Implementation Spec: Reading Attempt Scoring

Last updated: 2026-05-27

## Objective

Add the core coaching loop: the adult tester reads a target, the Realtime tutor calls a backend scoring tool, the backend records the attempt and updates simple skill state, and the tutor gives brief feedback based on backend policy.

## End State

- `attempts` table exists.
- `skill_states` table exists.
- Manual typed/debug scoring endpoint exists.
- `score_attempt` tool exists.
- Hint level is tracked.
- Correct attempts can advance to the next activity.
- Close, unclear, and incorrect attempts produce bounded retry or hint behavior.
- Debug dashboard shows attempts and skill state.

## Phase Breakdown

- [Phase 1: Attempt Persistence and Manual Scoring](./phase-1-attempt-persistence-and-manual-scoring.md)
- [Phase 2: Score Attempt Tool](./phase-2-score-attempt-tool.md)
- [Phase 3: Skill State Updates](./phase-3-skill-state-updates.md)
- [Phase 4: Feedback and Advancement Loop](./phase-4-feedback-and-advancement-loop.md)

## Key Decisions

- For adult v0, use the Realtime model's heard text and confidence as scoring input.
- Backend owns the scoring categories and resulting next action.
- Do not claim child pronunciation accuracy from this prototype.
- Do not mark mastery from one successful attempt.
- Keep retry behavior simple: one unclear retry, then guided help.

## Scoring Outcomes

```text
correct_independent
correct_with_hint
close
incorrect
uncertain
```

## Acceptance Criteria

- Adult says `mat`.
- Tutor calls `score_attempt`.
- Backend records target, heard text, confidence, attempt kind, outcome, and hint level.
- Correct independent read advances to the next activity.
- Close or incorrect read triggers a short hint path.
- Debug dashboard shows attempt history and skill counters.

## Revisit After This Milestone

- Tune close-enough rules based on adult testing.
- Decide whether tap-to-talk is mandatory for reliable attempt boundaries.
- Decide which scoring behavior is unacceptable before any future child testing.
