# Debug: Realtime Prompt Log Not Visible

## Environment

- Date: 2026-05-27
- Runtime mode: local prototype with Vite web dev server, Fastify API server, browser Realtime WebRTC call, and server Realtime sideband.
- Relevant services/dependencies: `pnpm dev` / `concurrently`, Vite proxy, Fastify session event stream, `apps/server/src/services/sideband.ts`, `apps/web/src/App.tsx`, `packages/prompts/src/index.ts`.

## Repro / Observed

1. Start the local app.
2. Start a new Realtime voice session.
3. The Realtime tutor says something like "the lesson is still running, and I'll talk again when it's ready."
4. The expected `Realtime prompt log:` entry is not visible in the current conductor/debug logs.

## Expected

- Realtime startup should use the latest generated prompt and current practice state.
- The tutor should not say loading/running/waiting filler unless a backend tool result explicitly reports an audio error.
- When the sideband sends a `session.update`, diagnostics should expose the exact prompt context so we can inspect:
  - current activity
  - learner target
  - audio readiness
  - next expected action
  - tool names
  - generated instructions

## Current Implementation Review

### Prompt Log Path

- `apps/server/src/services/sideband.ts` builds the Realtime instructions in `sendSessionUpdate`.
- `sendSessionUpdate` calls `publishPromptLog`.
- `publishPromptLog` does not write to stdout or Fastify logs. It publishes a `debug_event` through `sessionEventHub`.
- Therefore `concurrently` should not be expected to show `Realtime prompt log:` in the terminal. It will only show normal server stdout/stderr.

### Browser Diagnostic Path

- The browser subscribes to `/api/sessions/:sessionId/events` with `EventSource`.
- `App.tsx` marks event stream readiness when it receives the SSE `ready` event.
- Voice start is gated on `eventStreamStatus === "connected"`, so the normal path should have an active SSE subscription before Realtime starts.
- `debug_event` patches go through `recordConductorDiagnostic` and are stored in `conductorLog`.
- The visible Conductor list only renders the latest 8 conductor events.
- The copyable diagnostics JSON includes only the latest 20 conductor events.
- The in-memory diagnostic limit is 40 events.

### Dev Server Path

- Root `pnpm dev` runs `concurrently` with:
  - `pnpm --filter @phonex/server dev`
  - `pnpm --filter @phonex/web dev`
- Server dev runs `tsx watch src/index.ts`.
- Web dev runs Vite on `127.0.0.1:${WEB_PORT || 5173}`.
- Vite proxies `/api` and `/health` to `127.0.0.1:${API_PORT || 4000}`.

## Findings

- There is currently no feature flag to enable prompt logs.
- The prompt log is an SSE/browser diagnostic event, not a terminal log. This makes the current name "prompt log" misleading.
- If the user is looking only at the `concurrently` terminal output, they will not see it.
- If the user is looking at the visible Conductor list, the prompt log can be hidden because only 8 recent conductor events are shown.
- If enough provider/tool/UI debug events arrive after startup, the prompt log can be pushed out of the copyable payload because it only includes the latest 20 conductor events.
- If an old server process is still bound to the API port that Vite proxies to, the browser may be talking to a server that does not include the prompt-log patch.
- If the app is served from a built/previewed frontend but pointed at a manually run old backend, the frontend can be current while sideband diagnostics are stale.
- `sessionEventHub` has no replay buffer. Any debug event emitted before the active browser `EventSource` subscription exists is lost. Voice start gating should prevent this in the normal path, but an EventSource reconnect or stale UI state could still create a race.

## Top Hypotheses

1. **The prompt log is going to the browser, not the terminal.**
   - Most likely if the team expected `concurrently` output to include it.
   - Check: copy the diagnostic JSON and search for `Realtime prompt log`.

2. **The prompt log is present but hidden/evicted in the UI diagnostics.**
   - Likely if several `provider_response`, tool, app-audio, and turn-state events happen quickly.
   - The visible list shows only 8 conductor events; copied JSON includes only 20.

3. **The browser is connected to an older server process.**
   - Likely if `Realtime sideband connected.` appears but no `Realtime prompt log:` ever appears after a fresh restart.
   - Vite proxies to `API_PORT` default `4000`; another process on that port can make code changes appear missing.

4. **The sideband never reaches `sendSessionUpdate` for the observed run.**
   - Less likely if `Realtime sideband connected.` appears, because `sendSessionUpdate` is called immediately after that log in the sideband `open` handler.
   - More likely if the Realtime call has no `callId`, the sideband fails to connect, or the app is running against a server version before sideband startup.

5. **The tutor phrase is a provider-generated response outside our sideband-created response context.**
   - Existing logs like `Realtime response.created: provider_response` indicate responses without our `phonex_response_reason` metadata.
   - That can happen when the provider responds to learner audio or other conversation state, and it may not be governed by the exact sideband follow-up flow we expect.

## Proposed Next Fixes

- Add a server stdout log for prompt/session updates in addition to the SSE debug event, so `concurrently` users can see the prompt context.
- Add a dedicated prompt-log store or UI section instead of mixing long prompt payloads into the bounded conductor event list.
- Include a compact `promptLogCount` / `lastPromptLogAt` field in diagnostics so we can tell whether logs are absent or merely hidden.
- Add a startup sanity debug event with the API process PID/version marker so the browser can reveal when it is connected to an old server.
- Consider suppressing provider-originated filler responses while `app_audio_playing` or `processing`, or route them through a stricter wait/no-op path.

## Fast Manual Checks

1. In the copied diagnostics JSON, search for `Realtime prompt log`.
2. Confirm the UI says event stream is `connected` before pressing Start voice.
3. Confirm the server terminal shows the current dev server, not an older `node dist` process.
4. Confirm `WEB_PORT` and `API_PORT` match the browser URL and Vite proxy target.
5. After restarting both server and web, start a fresh session and look for:
   - `Realtime sideband connected.`
   - `Realtime prompt log:`
   - `Realtime response.create sent: session_start.`

## Open Questions

- Should prompt logs be visible in the terminal, the browser diagnostic panel, or both?
- Should prompt logs include full generated instructions by default, or should the UI show a compact summary with a copy-to-expand option?
- Are testers currently using root `pnpm dev`, separate package dev commands, built `dist`, or a custom process manager?
- Is the phrase "lesson is still running" coming from a provider-originated response while app audio is playing, or from a sideband follow-up response whose context metadata is missing?
