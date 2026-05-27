# Phase 1: Sideband Connection and Dispatcher

## Goal

Create the backend sideband connection and generic tool dispatch path.

## Scope

In scope:

- sideband connection from server to Realtime session.
- tool schema registration.
- function-call extraction.
- argument validation.
- dispatch table.
- function-call output response.
- `tool_events` table.

Out of scope:

- scoring tools.
- custom word tools.
- retry-heavy connection management.

## Implementation Notes

The semantic flow is:

```text
Realtime emits completed function call
server validates tool name and arguments
server executes local handler
server persists tool event
server sends function_call_output
server asks Realtime to continue
```

Provider event names and payload details must be verified while implementing. Keep extraction isolated so this file is easy to update.

## Acceptance Criteria

- Sideband connects after Realtime call creation.
- Tool schemas are registered.
- Unknown tools fail safely and visibly.
- Valid tool calls produce persisted `tool_events`.
- Debug dashboard shows latest tool call and result.

## Dependencies

- Milestone 4 Realtime call ID capture.

## Unknowns To Revisit

- Current provider event names.
- Whether sideband reconnect is necessary for v0 or only debug-visible failure is enough.
