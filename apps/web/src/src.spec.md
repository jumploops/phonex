# src

React source for the browser app shell.

## Files

### `main.tsx`
- Purpose: React root entrypoint.
- Key exports or entry points: renders `App`.
- Important dependencies: React DOM.

### `App.tsx`
- Purpose: Main local practice screen with session startup, current activity loading, tappable word card, discrete blend steps, cached audio playback, browser-to-backend app-audio lifecycle reporting, previous/next navigation, session UI patch consumption, Realtime voice controls with activity/audio/event readiness gating, practice turn-state display, debug panel, and Realtime/conductor diagnostic sidepanel.
- Key exports or entry points: `App`.
- Important dependencies: API client, shared API and phonics types, browser local storage, EventSource, audio element playback, Web Audio fallback tones, Realtime client, clipboard API and textarea selection fallback for copyable diagnostics. Server-driven modeled sequences can play from their patch payload even when the matching `show_activity` patch has just arrived and React state has not committed yet.

### `api.ts`
- Purpose: Small browser API client for local server endpoints.
- Key exports or entry points: `getHealth`, `createDevProfile`, `createSession`, `getSession`, `getCurrentActivity`, `advanceActivity`, `previousActivity`, `prewarmActivityAudio`, `getToolEvents`, `createSessionEventSource`, `reportAppAudioEvent`, `createRealtimeCall`.
- Important dependencies: fetch, EventSource, shared API types.

### `realtimeClient.ts`
- Purpose: Browser Realtime WebRTC wrapper for microphone permission, peer connection setup, compact data channel event logging, local mic activity diagnostics, input mute/unmute, remote tutor audio suppression during local app audio, and teardown. Session start behavior is now driven by backend sideband tools rather than a browser greeting event.
- Key exports or entry points: `startRealtimeSession`, `RealtimeClientState`, `RealtimeClientHandle`, `RealtimeEventSummary`, `MicActivitySummary`.
- Important dependencies: browser WebRTC, Web Audio, media, and `createRealtimeCall` APIs.

### `styles.css`
- Purpose: App shell styling.
- Key exports or entry points: global CSS and practice shell classes.
- Important dependencies: browser CSS.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: browser fetch, media, and WebRTC APIs.
- Internal dependencies: server endpoints proxied by Vite and shared activity/audio/Realtime payloads.
- Important contracts: the first screen is a working practice surface, not a marketing page; step and grapheme taps map to backend/phonics-provided audio target refs when available; automated sequence patches reuse the same local playback path and report app-audio start/completion/failure to the backend; Realtime voice can start only after the current activity, audio cache, and session event stream are ready; app-audio completion moves to a short processing state until the sideband invite completes; provider `response.done` events are diagnostic only and do not globally force the UI to `waiting_for_tap`; UI patches are ignored unless they match the active session; revision-tagged UI patches update the local session `stateRevision`; diagnostic logs keep compact metadata, voice start readiness, conductor debug events, stale-request summaries, tool result revisions, and local mic energy levels only; the conductor sidepanel and copyable payload retain the latest 100 conductor events for Realtime debugging; raw audio is not stored by the browser app.

## TODOs / Technical Debt

- [ ] Add deeper accessibility review after push-to-talk and scoring controls exist.
- [ ] Revisit the diagnostic sidepanel once short-sound VAD behavior is understood so prototype-only logging does not become permanent learner UI.
