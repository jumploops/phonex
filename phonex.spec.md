# Phonex

Root workspace for the adult-tested local prototype of the AI-assisted early reading practice app.

## Files

### `AGENTS.md`
- Purpose: Operating procedures for humans and code assistants working in this repository.
- Key exports or entry points: Repository rules, setup commands, documentation workflow, and current contracts.
- Important dependencies: Complements this root spec and the milestone plans in `plan/init/`.

### `README.md`
- Purpose: Human-facing project overview, demo link, prototype status, and local setup guide.
- Key exports or entry points: Logo, demo video, milestone progress summary, dependency install, local Postgres setup, migration, dev commands, reset command, and docs index.
- Important dependencies: `.env.example`, `pnpm`, local Postgres, root logo assets.

### `fonex_logo.png`
- Purpose: Root logo asset for project presentation.
- Key exports or entry points: Opaque logo image.
- Important dependencies: None.

### `fonex_logo_transparent.png`
- Purpose: Transparent root logo asset used by `README.md`.
- Key exports or entry points: 1000x1000 RGBA PNG.
- Important dependencies: None.

### `package.json`
- Purpose: Root `pnpm` workspace manifest and command entrypoint.
- Key exports or entry points: `pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm db:migrate`.
- Important dependencies: `concurrently`, `typescript`, workspace packages.

### `pnpm-workspace.yaml`
- Purpose: Declares workspace package globs for apps and packages.
- Key exports or entry points: `apps/*`, `packages/*`.
- Important dependencies: `pnpm`.

### `tsconfig.base.json`
- Purpose: Shared TypeScript compiler defaults.
- Key exports or entry points: strict ES2022 settings inherited by workspace packages.
- Important dependencies: TypeScript.

### `.env.example`
- Purpose: Documents required local environment variables.
- Key exports or entry points: `DATABASE_URL`, `API_HOST`, `API_PORT`, `WEB_PORT`, optional OpenAI TTS and Realtime settings.
- Important dependencies: Local Postgres and OpenAI API only for cache misses or Realtime voice.

### `.gitignore`
- Purpose: Keeps generated dependencies, builds, local env files, and audio cache files out of git.
- Key exports or entry points: ignores `node_modules/`, `dist/`, `.env*`, and generated files under `data/audio-cache/` while keeping the cache spec.
- Important dependencies: None.

## Subfolders

### `apps/` -> [`apps.spec.md`](./apps/apps.spec.md)
- Purpose: Runnable application packages.

### `packages/` -> [`packages.spec.md`](./packages/packages.spec.md)
- Purpose: Shared internal libraries.

### `drizzle/` -> [`drizzle.spec.md`](./drizzle/drizzle.spec.md)
- Purpose: SQL migrations for local Postgres.

### `data/` -> [`data.spec.md`](./data/data.spec.md)
- Purpose: Local generated runtime data.

### `debug/` -> [`debug.spec.md`](./debug/debug.spec.md)
- Purpose: Bug investigation notes captured before implementation fixes.

### `design/` -> [`design.spec.md`](./design/design.spec.md)
- Purpose: Design notes captured before non-trivial architecture changes.

### `plan/` -> [`plan.spec.md`](./plan/plan.spec.md)
- Purpose: Intent docs and milestone implementation plans.

### `reference/` -> [`reference.spec.md`](./reference/reference.spec.md)
- Purpose: Product and initial v0 scope reference material.

## Dependencies / Contracts

- External dependencies: Node.js 22+, pnpm 10+, local Postgres 17+.
- Internal dependencies: Root commands orchestrate `apps/server`, `apps/web`, and internal packages.
- Important contracts: v0 is adult-test only, uses local Postgres through `DATABASE_URL`, caches generated audio under `data/audio-cache/`, routes Realtime calls and current-state sideband tools through the backend, uses session-scoped `stateRevision` to guard guided progression from stale context, uses prototype in-memory conductor state for app-audio lifecycle and repeat progress before Milestone 6 scoring, streams UI patches over local SSE, and does not require Docker for the database.

## TODOs / Technical Debt

- [ ] Add scoring and word-explorer contracts as later milestones create more implementation surface.
