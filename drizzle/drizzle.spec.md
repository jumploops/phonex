# drizzle

SQL migration files for local Postgres.

## Files

### `migrations/0001_local_app_shell.sql`
- Purpose: Creates Milestone 1 persistence tables.
- Key exports or entry points: `profiles`, `practice_sessions`, and session profile index.
- Important dependencies: local Postgres.

### `migrations/0002_phonics_engine_word_card.sql`
- Purpose: Creates Milestone 2 word and activity tables.
- Key exports or entry points: `words`, `activities`, and activity lookup indexes.
- Important dependencies: local Postgres, `practice_sessions`.

## Subfolders

### `migrations/` -> [`migrations.spec.md`](./migrations/migrations.spec.md)
- Purpose: Ordered SQL migrations applied by `apps/server/src/db/migrate.ts`.

## Dependencies / Contracts

- External dependencies: local Postgres.
- Internal dependencies: server migration runner and Drizzle schema.
- Important contracts: Migration filenames are used as applied versions in `schema_migrations`.

## TODOs / Technical Debt

- [ ] Add a spec inside `migrations/` if migration tooling becomes more complex.
