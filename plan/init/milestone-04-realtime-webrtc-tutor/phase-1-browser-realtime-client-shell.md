# Phase 1: Browser Realtime Client Shell

## Goal

Build the frontend client wrapper for starting, monitoring, muting, and closing a Realtime WebRTC session.

## Scope

In scope:

- `RTCPeerConnection` setup.
- mic permission request.
- remote audio element setup.
- data channel creation.
- connect, mute, unmute, and close helpers.
- UI state for voice connection.

Out of scope:

- Backend sideband tools.
- Attempt scoring.
- Audio recording or raw audio storage.

## Implementation Notes

The client should be small and disposable. Keep browser media code behind one module so it can be adjusted without touching practice UI components.

Suggested states:

```text
idle
requesting_microphone
connecting
connected
muted
closed
error
```

## Acceptance Criteria

- Browser can create an offer.
- Mic permission failures show a clear UI error.
- Remote audio can be attached when tracks arrive.
- Closing the session stops local mic tracks.

## Dependencies

- Milestone 3 is not strictly required, but the practice screen should exist.

## Unknowns To Revisit

- Whether Safari support matters for v0.
- Whether tap-to-talk should disable the mic track or gate attempt handling in the backend later.
