# AGENTS.md

> How humans and code assistants operate in this repository while building Phonex.
> This document complements the current-state root spec: [`phonex.spec.md`](./phonex.spec.md).

---

## 1) Project Overview

Phonex is an adult-tested local prototype for an AI-assisted early reading practice app.

Top-level areas:

- `apps/server/`: Fastify API server, local Postgres access, and local migrations.
- `apps/web/`: Vite React browser app.
- `packages/shared/`: Shared API schemas and TypeScript types.
- `packages/phonics/`: Deterministic seed word plans and v0 phonics progression helpers.
- `packages/prompts/`: Realtime tutor prompt and session configuration builders.
- `drizzle/`: SQL migrations for local Postgres.
- `data/audio-cache/`: Generated local TTS audio files, ignored except for its spec.
- `plan/`: Intent docs and milestone plans.
- `debug/`: Debug investigations captured before bug fixes.
- `reference/`: Product and initial v0 reference docs.

Core concepts:

- Adult-only prototype usage until privacy, safety, parental account, data retention, and compliance work exists.
- Local Postgres as the primary v0 database path.
- Backend-owned learning rules, progression, scoring, persistence, and UI state.
- Realtime coach owns voice and pacing only; it must use backend tools for product decisions once tool support exists.

For current-state details, see [`phonex.spec.md`](./phonex.spec.md).

---

## 2) Documentation System

This repository uses two complementary documentation types:

| Doc Type | Purpose | Timing |
|----------|---------|--------|
| `design/` docs | Capture problem framing, alternatives, tradeoffs, and the proposed shape of a change | Before non-trivial design or architecture changes |
| `plan/` docs | Capture implementation scope, acceptance criteria, rollout, validation, and phased execution details | Before substantial work |
| `debug/` docs | Capture reproduction, evidence, hypotheses, and proposed fixes | Before bug fixes when the cause is not obvious |
| `*.spec.md` docs | Capture the current state of code, folders, responsibilities, dependencies, and technical debt | Updated while code changes are made |

Intent docs explain what we plan to do. `*.spec.md` files explain what exists now.

When changing code:

1. Read the relevant `*.spec.md` file before editing a folder.
2. Update the relevant intent doc when the planned scope changes.
3. Update affected `*.spec.md` files in the same change as code.

Use searchable spec markers when needed:

- `<!-- SPEC:TODO -->` for known debt or follow-up.
- `<!-- SPEC:UNKNOWN -->` for behavior that needs later review.
- `<!-- SPEC:VERIFY -->` for assumptions that should be validated.

---

## 3) Repo Layout

| Path | Purpose | Notes |
|------|---------|-------|
| `apps/server/` | Fastify backend | TypeScript, Drizzle ORM, local Postgres |
| `apps/web/` | Browser app | Vite, React, TypeScript |
| `packages/shared/` | Shared API contracts | Zod schemas and TypeScript types |
| `packages/phonics/` | Deterministic phonics engine | Seed word plans and progression helpers |
| `packages/prompts/` | Prompt builders | Placeholder until Realtime milestones |
| `drizzle/` | SQL migrations | Applied by `pnpm db:migrate` |
| `data/` | Local generated runtime data | Generated files are not committed |
| `plan/init/` | Initial v0 implementation plan | Milestone and phase docs |
| `debug/` | Debug notes | Reproduction, evidence, hypotheses |
| `reference/` | Product reference docs | Source product spec and initial v0 scope |

Key docs:

- [`phonex.spec.md`](./phonex.spec.md) - root current-state spec
- [`plan/init/implementation-spec.md`](./plan/init/implementation-spec.md) - v0 milestone plan
- [`reference/product-spec.md`](./reference/product-spec.md) - product spec
- [`reference/init-v0-plan.md`](./reference/init-v0-plan.md) - original v0 scope

---

## 4) Build, Test, And Local Run

Install dependencies:

```bash
pnpm install
```

Create the local database:

```bash
createdb phonex_dev
```

Create local env:

```bash
cp .env.example .env
```

Run migrations:

```bash
pnpm db:migrate
```

Run locally:

```bash
pnpm dev
```

Build:

```bash
pnpm build
```

Typecheck:

```bash
pnpm typecheck
```

Test:

```bash
pnpm test
```

Local ports:

- Web: `http://localhost:5173`
- Server: `http://127.0.0.1:4000`

Rules:

- Run package-local commands from the owning package when debugging one package.
- Keep local Postgres as the primary database workflow. Do not make Docker the required database path.
- Schema migrations live in `drizzle/migrations/` and are applied through `pnpm db:migrate`.

---

## 5) Operating Rules

### 5.1) Read Specs First

Before modifying a folder, read its `*.spec.md` file.

If a folder has source files and no spec, create the folder spec as part of the change.

### 5.2) Write Intent Docs Before Code

Use the existing milestone plan under `plan/init/` for initial v0 work.

Create or update:

- `design/` docs for non-trivial design or architecture decisions.
- `plan/` docs for substantial implementation changes.
- `debug/` docs before bug fixes when the cause or fallback is unclear.

### 5.3) Update Specs While Changing Code

Update specs when adding, deleting, or changing files, folders, APIs, dependencies, architecture, or technical debt.

### 5.4) Read Files In Full

Do not rely on partial snippets when analyzing or editing files. Read full files before making changes. If tooling limits prevent that, ask for the full content.

### 5.5) Build/Run Failures

If an authoritative build, test, migration, or run command fails and the next step is unclear:

- record the exact command
- record the exact error output
- add or update a `debug/` note if the issue matters to the task
- stop and escalate unless the repository already documents the fallback

### 5.6) Contract Changes Require Docs

If you change an API, schema, environment variable, command, auth/ownership rule, or future Realtime/tool contract, update matching docs and specs in the same change.

### 5.7) Ownership And Permissions

Before adding a user-facing route, stream, loader, job, or shared data read/write path, identify:

- who owns the resource
- how the acting user or system identity is resolved
- where authorization happens before data is read, written, or streamed
- which records must be stamped with creator or acting identity

The current local prototype has no auth. It uses one explicit adult dev profile, `profile_dev_adult`, for local prototype data only.

---

## 6) Core Contracts

### 6.1) Prototype Boundary

- v0 is adult-test only.
- Do not claim the app is ready for real child use.
- Do not store raw audio by default.
- Do not add third-party analytics in child-facing flows.
- Do not add open-ended chatbot behavior.

### 6.2) Local Runtime

- The server requires `DATABASE_URL`.
- Local Postgres is the primary database path.
- `OPENAI_API_KEY` is required when generating missing TTS cache files or starting Realtime voice.
- `POST /api/dev/reset` is local-development only and must not be available in production.

### 6.3) API Surface

Current local endpoints:

```text
GET  /health
POST /api/profiles/dev
POST /api/sessions
GET  /api/sessions/:sessionId
GET  /api/sessions/:sessionId/activity
GET  /api/sessions/:sessionId/events
GET  /api/sessions/:sessionId/tool-events
POST /api/sessions/:sessionId/app-audio-event
POST /api/sessions/:sessionId/activity/next
POST /api/sessions/:sessionId/activity/previous
GET  /api/activities/:activityId
GET  /api/audio-assets/:audioAssetId
POST /api/audio-assets/prewarm
POST /api/realtime/call
POST /api/dev/reset
```

API responses serialize dates as ISO strings.

### 6.4) Data Model

Current tables:

- `profiles`
- `practice_sessions`
- `words`
- `activities`
- `audio_assets`
- `tool_events`
- `schema_migrations`

`profile_dev_adult` is the fixed adult local development profile.

---

## 7) Code Conventions

- TypeScript is strict.
- Use Zod for shared request/response schemas when useful.
- Use Drizzle table definitions for database schema.
- Keep app packages dependent on shared packages, not the reverse.
- Keep package exports app-independent.
- Prefer deterministic backend logic for learning rules.

---

## 8) Definition Of Done

A task is complete when:

- [ ] code, docs, and specs agree
- [ ] relevant `design/`, `plan/`, or `debug/` docs exist and are current
- [ ] affected `*.spec.md` files are updated
- [ ] tests or typechecks were run where appropriate
- [ ] migration or schema changes were applied or documented
- [ ] no new TODOs were introduced without explanation

---

## 9) Quick Reference

Find spec files:

```bash
find . -name "*.spec.md" -type f
```

Find spec markers:

```bash
grep -rn "SPEC:\(UNKNOWN\|TODO\|VERIFY\)" --include="*.spec.md" .
```

Read the root current-state spec:

```bash
cat phonex.spec.md
```

---

*Last updated: 2026-05-27*
