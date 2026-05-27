# migrations

Ordered SQL migrations applied to local Postgres.

## Files

### `0001_local_app_shell.sql`
- Purpose: Creates the Milestone 1 database tables and indexes.
- Key exports or entry points: `profiles`, `practice_sessions`, `practice_sessions_profile_id_idx`.
- Important dependencies: local Postgres.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres.
- Internal dependencies: migration runner in `apps/server/src/db/migrate.ts`.
- Important contracts: filenames are stored in `schema_migrations.version` after application.

## TODOs / Technical Debt

- [ ] Add rollback guidance if migrations become non-trivial.
