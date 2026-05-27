# Phase 2: Deterministic Progression and Activity Model

## Goal

Create the backend lesson planner that selects and persists the current activity.

## Scope

In scope:

- `activities` table.
- `words` table for seed word plans.
- deterministic `getNextActivity`.
- activity status and phase transitions.
- API endpoint for reading an activity.

Out of scope:

- Adaptive branching from scoring.
- Realtime tools.
- Skill mastery updates.

## Implementation Notes

Start with a fixed sequence:

```text
m -> a -> t -> am -> at -> mat -> sat -> sam -> tap -> pat -> cat -> cap -> map
```

The planner can later branch, but v0 first needs a stable path for UI and voice integration.

Suggested activity shape:

```text
id
session_id
type
status
phase
word_id
word_plan_json
created_at
completed_at
```

The activity record should snapshot the word plan so old sessions remain understandable after seed plans evolve.

## Acceptance Criteria

- `getNextActivity` creates an activity if the session has none.
- Repeated reads return the active activity instead of duplicating it.
- Completing an activity advances to the next item in the fixed sequence.
- The API returns enough data for the word card and debug panel.

## Dependencies

- Phase 1 shared contracts and seed plans.

## Unknowns To Revisit

- Whether activity completion should be explicit in the API or inferred from later scoring outcomes.
- How much activity phase state should live server-side before Realtime tools exist.
