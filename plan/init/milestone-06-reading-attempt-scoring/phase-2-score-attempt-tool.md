# Phase 2: Score Attempt Tool

## Goal

Let the Realtime tutor submit heard attempts to backend scoring.

## Scope

In scope:

- `score_attempt` tool schema.
- argument validation.
- backend handler.
- tool result with feedback policy and next recommendation.
- prompt update requiring tool use after user attempts.

Out of scope:

- custom word requests.
- advanced speech confidence calibration.

## Implementation Notes

Tool input:

```text
sessionId
activityId
targetText
heardText
confidence
attemptKind
```

The backend should verify:

- session exists
- activity belongs to session
- target matches active activity
- attempt kind is valid for activity

Do not trust the tutor's target if it conflicts with backend state.

## Acceptance Criteria

- Tutor calls `score_attempt` after a read attempt.
- Invalid activity or target is rejected safely.
- Valid calls produce persisted attempts.
- Tool output gives the tutor exact short feedback guidance.

## Dependencies

- Phase 1 manual scoring.
- Milestone 5 sideband tool dispatcher.

## Unknowns To Revisit

- Whether Realtime transcripts are accurate enough for short words.
- Whether tool timing should be gated by a push-to-talk UI state.
