# Phase 1: Attempt Persistence and Manual Scoring

## Goal

Build scoring behavior without depending on Realtime tool calls.

## Scope

In scope:

- `attempts` table.
- scoring function.
- `POST /api/activities/:activityId/manual-attempt`.
- debug UI for submitting heard text.
- debug UI for attempt history.

Out of scope:

- Realtime `score_attempt` tool.
- skill mastery.
- pronunciation analysis.

## Implementation Notes

Start with text normalization:

- lowercase
- trim whitespace
- strip simple punctuation
- compare exact word first
- use a small close-enough helper only for obvious v0 cases

The manual endpoint should accept:

```text
targetText
heardText
confidence
attemptKind
currentHintLevel
```

## Acceptance Criteria

- Manual scoring can produce every v0 outcome.
- Attempts are persisted.
- Attempts are linked to the activity.
- Debug dashboard updates after manual scoring.

## Dependencies

- Milestone 5 activity state.

## Unknowns To Revisit

- Exact close-enough policy for single-syllable words.
- Whether confidence should be an enum or numeric score after Realtime testing.
