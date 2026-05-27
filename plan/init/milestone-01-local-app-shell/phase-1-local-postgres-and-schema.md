# Phase 1: Local Postgres and Schema Baseline

## Goal

Connect the server to a developer-managed local Postgres database and create the first persistent records.

## Scope

In scope:

- Drizzle setup.
- `DATABASE_URL` environment variable.
- Initial migration for `profiles` and `practice_sessions`.
- Local setup docs for creating `phonex_dev`.
- Basic database health check.

Out of scope:

- Docker database workflow.
- Production connection pooling.
- Auth, users, or parent accounts.

## Implementation Notes

Document setup around local Postgres:

```text
createdb phonex_dev
DATABASE_URL=postgres://localhost/phonex_dev
pnpm db:migrate
```

The exact commands may vary by OS and installation method, so keep them practical and note the expected `DATABASE_URL` shape.

Baseline schema:

```text
profiles
  id
  label
  created_at

practice_sessions
  id
  profile_id
  status
  mode
  realtime_call_id
  started_at
  ended_at
  summary_json
```

## Acceptance Criteria

- Migrations run against local Postgres.
- Server startup fails clearly when `DATABASE_URL` is missing.
- Server can create or reuse an adult dev profile.
- Server can create a practice session for that profile.

## Dependencies

- Phase 0 tooling scaffold.

## Unknowns To Revisit

- Whether to use generated IDs from a shared helper or database defaults.
- Whether reset behavior should truncate all tables or only dev-owned rows once more tables exist.
