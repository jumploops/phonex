# Phase 2: Web and Server Shell

## Goal

Create the first browser-to-server session flow.

## Scope

In scope:

- Fastify app startup.
- Health endpoint.
- Dev profile endpoint.
- Session create and read endpoints.
- Vite React shell with a start practice action.
- Simple API client in the web app.

Out of scope:

- Phonics word card.
- Realtime voice.
- TTS.
- Debug dashboard beyond raw IDs/status.

## Implementation Notes

The first screen should be a working app surface, not a landing page. Keep it utilitarian:

- Start practice button.
- Current session status.
- Server connection status.
- Clear local error state if the server or database is unavailable.

Keep CORS and dev proxy configuration simple and documented. Prefer a Vite proxy to avoid scattering absolute URLs in frontend code.

## Acceptance Criteria

- Browser can call the server through the configured local dev path.
- Clicking Start Practice creates or loads a dev profile and creates a session.
- Refreshing can recover or create a session without manual database edits.
- Errors are visible enough for local debugging.

## Dependencies

- Phase 1 local Postgres baseline.

## Unknowns To Revisit

- Final local ports.
- Whether session recovery should use local storage, URL state, or server lookup for v0.
