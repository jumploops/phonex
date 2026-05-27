# server

Fastify backend for local API endpoints, local Postgres persistence, and development migrations.

## Files

### `package.json`
- Purpose: Server package manifest and scripts.
- Key exports or entry points: `dev`, `build`, `start`, `typecheck`, `test`, `db:migrate`.
- Important dependencies: Fastify, Drizzle ORM, pg, dotenv, Zod, `ws`, `@phonex/shared`, `@phonex/phonics`, `@phonex/prompts`, OpenAI TTS and Realtime through `fetch` and sideband WebSocket.

### `tsconfig.json`
- Purpose: TypeScript config for the server package.
- Key exports or entry points: compiles `src/` to `dist/`.
- Important dependencies: root `tsconfig.base.json`.

## Subfolders

### `src/` -> [`src.spec.md`](./src/src.spec.md)
- Purpose: Server source code.

## Dependencies / Contracts

- External dependencies: local Postgres through `DATABASE_URL`; OpenAI API through `OPENAI_API_KEY` when generating missing audio cache files or creating Realtime calls.
- Internal dependencies: `@phonex/shared` request and response schemas.
- Important contracts: Server startup requires `DATABASE_URL`; v0 has no auth and uses a single adult dev profile endpoint; lesson progression, audio cache metadata, privileged Realtime session config, sideband tools, and UI patches are backend-owned.

## TODOs / Technical Debt

- [ ] Replace local-only reset behavior as soon as non-dev profile data exists.
