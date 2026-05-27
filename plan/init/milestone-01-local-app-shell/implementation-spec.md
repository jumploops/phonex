# Milestone 1 Implementation Spec: Local App Shell

Last updated: 2026-05-27

## Objective

Create the smallest working project skeleton that can run a browser app, a Fastify backend, and a local Postgres-backed session flow.

This milestone should not use OpenAI yet. It should prove that the development loop, data connection, and basic app boundaries are sound.

## End State

- TypeScript `pnpm` monorepo exists.
- Vite React app runs locally.
- Fastify server runs locally.
- Local Postgres is configured through `DATABASE_URL`.
- Drizzle schema and first migration exist.
- Adult dev profile and practice session creation work.
- AGENTS.md is updated with actual commands and layout after setup exists.

## Phase Breakdown

- [Phase 0: Repo and Tooling Scaffold](./phase-0-repo-and-tooling.md)
- [Phase 1: Local Postgres and Schema Baseline](./phase-1-local-postgres-and-schema.md)
- [Phase 2: Web and Server Shell](./phase-2-web-and-server-shell.md)
- [Phase 3: Developer Workflow and Docs](./phase-3-dev-workflow-and-docs.md)

## Key Decisions

- Use local Postgres as the primary database path.
- Do not add Docker Compose as the required v0 database workflow.
- Use Drizzle because v0 needs simple SQL migrations and flexible JSONB fields.
- Keep auth out of v0; create a single adult development profile through an explicit dev endpoint.
- Keep the first APIs narrow: health, profile, session, and session readback.

## Initial API Surface

```text
GET  /health
POST /api/profiles/dev
POST /api/sessions
GET  /api/sessions/:sessionId
POST /api/dev/reset
```

`POST /api/dev/reset` is allowed only in local development and should be visibly marked as destructive.

## Initial Tables

- `profiles`
- `practice_sessions`

The later tables should wait until their milestones so each migration matches working behavior.

## Acceptance Criteria

- `pnpm install` succeeds.
- `pnpm dev` starts web and server.
- Server health endpoint returns success.
- A local database can be created without Docker.
- Drizzle migration creates baseline tables.
- Browser can create or load an adult dev profile.
- Browser can create a practice session and display its ID.
- AGENTS.md no longer contains placeholders for commands that are known after setup.

## Revisit After This Milestone

- Confirm final app package names and ports.
- Confirm whether root-level or package-level commands are the most reliable.
- Update later docs if setup choices differ from this plan.
