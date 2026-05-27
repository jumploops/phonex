# Phase 2: UI Patch SSE Stream

## Goal

Give the backend a deterministic path for updating browser state independent of the Realtime data channel.

## Scope

In scope:

- `GET /api/sessions/:sessionId/events`.
- in-memory local SSE broadcaster.
- UI patch type schema.
- browser SSE client.
- patch reducer or state handler.

Out of scope:

- Multi-server broadcast.
- Durable event replay.
- Bidirectional WebSocket.

## Implementation Notes

Initial UI patch kinds:

```text
show_activity
set_phase
highlight
play_audio_and_highlight
show_choices
debug_event
```

Keep patches small and explicit. The browser should not infer lesson decisions from natural language.

## Acceptance Criteria

- Browser receives a test patch for the active session.
- Browser ignores patches for other sessions.
- Lost SSE connection is visible in debug state.
- Patch schema validation catches malformed backend patches during development.

## Dependencies

- Phase 1 dispatcher or a temporary test endpoint.

## Unknowns To Revisit

- Whether reconnect should reload current session state or rely on event replay.
- Whether patches should be persisted as session events later.
