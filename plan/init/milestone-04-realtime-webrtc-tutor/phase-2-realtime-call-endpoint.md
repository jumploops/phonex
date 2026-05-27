# Phase 2: Realtime Call Endpoint

## Goal

Add the backend endpoint that exchanges a browser SDP offer for a Realtime SDP answer.

## Scope

In scope:

- `POST /api/realtime/call`.
- session ownership check against the local adult dev profile.
- provider request construction.
- response parsing.
- saving returned Realtime call ID when available.
- clear provider error responses.

Out of scope:

- Sideband connection.
- Tool dispatch.
- Persisting full Realtime transcripts.

## Implementation Notes

The endpoint should accept the session ID and SDP offer, build the Realtime session configuration, call the provider, and return the SDP answer.

Keep implementation details behind a provider adapter:

```text
createRealtimeCall({ sessionId, sdpOffer, sessionConfig }) -> { sdpAnswer, callId }
```

Do not let the browser construct privileged session config directly.

## Acceptance Criteria

- Server rejects requests for unknown sessions.
- Server returns a valid answer on provider success.
- Server stores `realtime_call_id` when available.
- Provider errors are logged and surfaced clearly to the debug UI.

## Dependencies

- Phase 1 browser offer generation.

## Unknowns To Revisit

- Current Realtime endpoint and response headers must be verified during implementation.
- Whether `callId` is required for Milestone 4 or can wait until sideband work in Milestone 5.
