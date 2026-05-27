# src

React source for the browser app shell.

## Files

### `main.tsx`
- Purpose: React root entrypoint.
- Key exports or entry points: renders `App`.
- Important dependencies: React DOM.

### `App.tsx`
- Purpose: Main local practice screen with session startup, current activity loading, word card, blend slider, cached audio playback, session UI patch consumption, Realtime voice controls, and debug panel.
- Key exports or entry points: `App`.
- Important dependencies: API client, shared API and phonics types, browser local storage, EventSource, audio element playback, Web Audio fallback tones, Realtime client.

### `api.ts`
- Purpose: Small browser API client for local server endpoints.
- Key exports or entry points: `getHealth`, `createDevProfile`, `createSession`, `getSession`, `getCurrentActivity`, `advanceActivity`, `prewarmActivityAudio`, `getToolEvents`, `createSessionEventSource`, `createRealtimeCall`.
- Important dependencies: fetch, EventSource, shared API types.

### `realtimeClient.ts`
- Purpose: Browser Realtime WebRTC wrapper for microphone permission, peer connection setup, data channel logging, mute/unmute, and teardown. Session start behavior is now driven by backend sideband tools rather than a browser greeting event.
- Key exports or entry points: `startRealtimeSession`, `RealtimeClientState`, `RealtimeClientHandle`.
- Important dependencies: browser WebRTC APIs and `createRealtimeCall`.

### `styles.css`
- Purpose: App shell styling.
- Key exports or entry points: global CSS and practice shell classes.
- Important dependencies: browser CSS.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: browser fetch, media, and WebRTC APIs.
- Internal dependencies: server endpoints proxied by Vite and shared activity/audio/Realtime payloads.
- Important contracts: the first screen is a working practice surface, not a marketing page; slider steps map to backend-provided `blendSteps` and cached audio asset refs when available; UI patches are ignored unless they match the active session; raw audio is not stored by the browser app.

## TODOs / Technical Debt

- [ ] Add deeper accessibility review after push-to-talk and scoring controls exist.
