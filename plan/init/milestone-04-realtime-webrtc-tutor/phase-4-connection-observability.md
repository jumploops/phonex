# Phase 4: Connection Observability

## Goal

Make Realtime connection behavior inspectable during adult testing.

## Scope

In scope:

- Data channel event logging in the browser.
- Debug dashboard connection state.
- Basic timing markers for connect/disconnect.
- Server logs for provider call creation.
- Visible error messages for failed setup.

Out of scope:

- Full analytics.
- Transcript storage.
- Tool event persistence.

## Implementation Notes

Keep observability local and simple:

- connection state
- mic permission state
- last error
- last data channel event type
- call ID when available

Do not store raw audio.

## Acceptance Criteria

- A failed mic permission request can be diagnosed from the UI.
- A failed provider call can be diagnosed from server logs and UI error state.
- Successful connection shows call/session identifiers in debug state.

## Dependencies

- Phases 1 through 3.

## Unknowns To Revisit

- Which Realtime events should become persisted `tool_events` or session events after sideband tools are added.
