# src

Server source for app startup, route registration, environment loading, database access, and practice session services.

## Files

### `index.ts`
- Purpose: Server process entrypoint.
- Key exports or entry points: starts Fastify with configured host and port.
- Important dependencies: `createServer`, `env`, `closeDatabase`.

### `server.ts`
- Purpose: Fastify app factory and route registration.
- Key exports or entry points: `createServer`; routes for health, dev profile, sessions, current activity, session SSE events, session tool events, app-audio lifecycle events, next/previous activity, activity readback, audio asset serving, audio prewarm, Realtime SDP exchange, and dev reset.
- Important dependencies: `@fastify/cors`, `@phonex/shared/api`, practice, activity, conductor state, audio, practice state snapshots, session events, tool events, sideband handoffs, and Realtime service functions.

### `env.ts`
- Purpose: Loads local `.env` files and validates required server environment.
- Key exports or entry points: `env`.
- Important dependencies: `dotenv`, `DATABASE_URL`, optional OpenAI TTS and Realtime settings.

## Subfolders

### `db/` -> [`db.spec.md`](./db/db.spec.md)
- Purpose: Drizzle schema, Postgres client, and migration runner.

### `services/` -> [`services.spec.md`](./services/services.spec.md)
- Purpose: Domain services for profiles, practice sessions, and deterministic activities.

## Dependencies / Contracts

- External dependencies: Fastify runtime and Postgres.
- Internal dependencies: Shared API schemas, shared phonics/audio schemas, local database schema, `@phonex/phonics`, and `@phonex/prompts`.
- Important contracts: API responses serialize dates as ISO strings; session responses include `stateRevision`; activity responses snapshot the word plan stored on the activity row and include cached audio asset refs when available; app-audio lifecycle events are local-dev session/activity scoped and can trigger Realtime post-model invite handoff; manual next/previous navigation publishes revision-tagged `show_activity` patches and sends Realtime override handoff without restarting the call; Realtime calls accept browser SDP but build privileged session config server-side; session UI patches stream over local SSE.

## TODOs / Technical Debt

- [ ] Add structured route schemas if Fastify validation becomes useful after the API grows.
