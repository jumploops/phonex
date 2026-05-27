# apps

Runnable application packages for the Phonex prototype.

## Files

This folder currently contains app subfolders only.

## Subfolders

### `server/` -> [`server.spec.md`](./server/server.spec.md)
- Purpose: Fastify API server, local Postgres access, and development migrations.

### `web/` -> [`web.spec.md`](./web/web.spec.md)
- Purpose: Vite React browser app for the adult-tested local practice shell.

## Dependencies / Contracts

- External dependencies: Node.js, pnpm.
- Internal dependencies: Apps may depend on packages under `packages/`.
- Important contracts: Apps are runnable packages and should expose package-local `dev`, `build`, `typecheck`, and `test` scripts.

## TODOs / Technical Debt

- [ ] Add Realtime and phonics UI contracts in later milestones.
