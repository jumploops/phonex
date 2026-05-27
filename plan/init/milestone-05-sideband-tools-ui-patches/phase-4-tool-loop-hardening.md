# Phase 4: Tool Loop Hardening

## Goal

Make the tool-controlled session stable enough for scoring work.

## Scope

In scope:

- prompt tuning for tool use.
- duplicate tool-call protection.
- basic timeout/error handling.
- debug visibility for stuck states.
- manual fallback buttons for local testing.

Out of scope:

- Production-grade reliability.
- Full transcript inspection.

## Implementation Notes

Watch for:

- tutor speaking before UI patch lands
- duplicate `get_next_activity` calls
- tool arguments missing session or activity IDs
- tutor trying to teach unsupported content without tools

Prefer small guardrails in tool schemas and tool outputs over a large brittle prompt.

## Acceptance Criteria

- A normal session start consistently shows one selected activity.
- Duplicate start calls do not create duplicate active activities.
- Tool errors produce short, recoverable tutor behavior.
- Debug panel makes stuck states diagnosable.

## Dependencies

- Phase 3 activity tools.

## Unknowns To Revisit

- Whether the Realtime prompt needs stronger state-machine wording before scoring.
- Whether any tool should be split after observing actual misuse.
