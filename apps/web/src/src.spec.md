# src

React source for the browser app shell.

## Files

### `main.tsx`
- Purpose: React root entrypoint.
- Key exports or entry points: renders `App`.
- Important dependencies: React DOM.

### `App.tsx`
- Purpose: Main local practice shell.
- Key exports or entry points: `App`.
- Important dependencies: API client, shared API types, browser local storage.

### `api.ts`
- Purpose: Small browser API client for Milestone 1 endpoints.
- Key exports or entry points: `getHealth`, `createDevProfile`, `createSession`, `getSession`.
- Important dependencies: fetch, shared API types.

### `styles.css`
- Purpose: App shell styling.
- Key exports or entry points: global CSS and practice shell classes.
- Important dependencies: browser CSS.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: browser APIs.
- Internal dependencies: server endpoints proxied by Vite.
- Important contracts: the first screen is a working app surface, not a marketing page.

## TODOs / Technical Debt

- [ ] Add accessibility review after Milestone 2 introduces the word card and controls.
