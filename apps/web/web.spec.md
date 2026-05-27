# web

Vite React browser app for the local adult-tested practice shell.

## Files

### `package.json`
- Purpose: Web package manifest and scripts.
- Key exports or entry points: `dev`, `build`, `preview`, `typecheck`, `test`.
- Important dependencies: React, React DOM, Vite, `@phonex/shared`.

### `tsconfig.json`
- Purpose: TypeScript config for browser source.
- Key exports or entry points: includes `src` and `vite.config.ts`.
- Important dependencies: root `tsconfig.base.json`.

### `vite.config.ts`
- Purpose: Vite dev server configuration.
- Key exports or entry points: React plugin, `WEB_PORT` defaulting to `5173`, API proxy to `127.0.0.1:${API_PORT}` defaulting to `4000`.
- Important dependencies: `@vitejs/plugin-react`.

### `index.html`
- Purpose: Browser HTML entrypoint.
- Key exports or entry points: mounts `/src/main.tsx`.
- Important dependencies: Vite.

## Subfolders

### `src/` -> [`src.spec.md`](./src/src.spec.md)
- Purpose: React app source and styles.

## Dependencies / Contracts

- External dependencies: browser fetch, audio element, Web Audio fallback, WebRTC, and microphone APIs.
- Internal dependencies: Fastify API under `/api` and `/health`.
- Important contracts: local session ID is persisted in `localStorage` under `phonex.currentSessionId`; activity reads, audio prewarm requests, session UI patch SSE, tool event reads, and Realtime call setup are made through the server API.

## TODOs / Technical Debt

- [ ] Revisit voice control UX after scoring and push-to-talk requirements are clearer.
