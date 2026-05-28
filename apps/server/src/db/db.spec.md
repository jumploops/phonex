# db

Database schema, client, health check, and local migration runner.

## Files

### `schema.ts`
- Purpose: Drizzle table definitions for local persistence.
- Key exports or entry points: `profiles`, `practiceSessions`, `words`, `activities`, `audioAssets`, `toolEvents`, row types.
- Important dependencies: `drizzle-orm/pg-core`, shared `WordPlan` and audio asset types.

### `client.ts`
- Purpose: Shared Postgres pool and Drizzle client.
- Key exports or entry points: `pool`, `db`, `checkDatabase`, `closeDatabase`.
- Important dependencies: `pg`, `drizzle-orm/node-postgres`, `env`.

### `migrate.ts`
- Purpose: Local SQL migration runner for files in `drizzle/migrations`.
- Key exports or entry points: package script `pnpm --filter @phonex/server db:migrate`.
- Important dependencies: local Postgres through `DATABASE_URL`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres.
- Internal dependencies: root `drizzle/migrations` folder.
- Important contracts: migrations are applied once and tracked in `schema_migrations`; `practice_sessions.state_revision` is the v0 stale-state guard for guided Realtime progression; activity rows snapshot `word_plan_json`; audio files live on disk and `audio_assets` stores metadata plus file paths; Realtime tool calls are persisted as debug-visible `tool_events`.

## TODOs / Technical Debt

- [ ] Revisit whether to adopt Drizzle Kit metadata once schema generation becomes useful.
