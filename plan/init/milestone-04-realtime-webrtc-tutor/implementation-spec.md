# Milestone 4 Implementation Spec: Realtime WebRTC Tutor

Last updated: 2026-05-27

## Objective

Add a minimal Realtime voice tutor that can connect from the browser, greet the adult tester, listen, and respond with audio.

This milestone intentionally does not add backend tools yet. It validates the media path, browser permissions, connection lifecycle, and initial prompt behavior.

## End State

- Browser can create an `RTCPeerConnection`.
- Browser can request mic permission.
- Server can create a Realtime WebRTC call.
- Browser can receive remote tutor audio.
- Data channel events can be logged for debugging.
- Tutor prompt keeps responses short and reading-focused.
- Debug dashboard shows Realtime connection state.

## Phase Breakdown

- [Phase 1: Browser Realtime Client Shell](./phase-1-browser-realtime-client-shell.md)
- [Phase 2: Realtime Call Endpoint](./phase-2-realtime-call-endpoint.md)
- [Phase 3: Tutor Prompt and Session Config](./phase-3-tutor-prompt-and-session-config.md)
- [Phase 4: Connection Observability](./phase-4-connection-observability.md)

## Key Decisions

- Use WebRTC for browser audio.
- Route session creation through the Fastify backend.
- Do not expose long-lived provider secrets to the browser.
- Use tap-to-talk or push-to-talk behavior for early testing if semantic VAD is noisy.
- Keep tool definitions out until Milestone 5.

## Acceptance Criteria

- Adult tester can click Start Voice or equivalent.
- Browser asks for microphone permission.
- Realtime connection succeeds.
- Tutor speaks one short greeting.
- Adult can speak and receive an audio response.
- Debug state shows connected, disconnected, and error states.

## Revisit After This Milestone

- Verify current OpenAI Realtime model, WebRTC endpoint, and payload shape.
- Decide whether push-to-talk is required for Milestone 6 scoring.
- Decide which connection events should be persisted versus only shown in debug.

## Implementation Note

The code path is implemented against the official WebRTC call flow using backend-owned session configuration. Automated verification should not click Start Voice without explicit approval because that can transmit local microphone audio to OpenAI.
