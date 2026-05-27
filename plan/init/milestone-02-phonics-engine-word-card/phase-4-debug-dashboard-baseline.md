# Phase 4: Debug Dashboard Baseline

## Goal

Expose enough state for adult testing and implementation debugging before voice and tools are added.

## Scope

In scope:

- Collapsible debug panel.
- Current session ID and status.
- Current activity ID, type, phase, word, and sequence index.
- Word plan JSON preview.
- Required and introduced skills.
- Backend connection status.

Out of scope:

- Attempt history.
- Tool events.
- Audio cache stats.
- Generated word plans.

## Implementation Notes

This is an adult/prototype dashboard. Keep it visually separate from the practice surface and easy to collapse.

Do not optimize the dashboard prematurely. Plain JSON blocks or compact tables are acceptable if they help tune the core loop.

## Acceptance Criteria

- A developer can inspect why the current word is shown.
- Dashboard state updates when the activity advances.
- The child-facing surface remains uncluttered when debug is collapsed.

## Dependencies

- Phase 3 practice screen.

## Unknowns To Revisit

- Final dashboard organization once attempts, tool calls, and cache events exist.
