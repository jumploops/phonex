# Phase 0: Repo and Tooling Scaffold

## Goal

Create the monorepo structure and baseline TypeScript tooling.

## Scope

In scope:

- Root `package.json`.
- `pnpm-workspace.yaml`.
- Shared TypeScript config.
- `apps/web`.
- `apps/server`.
- `packages/shared`.
- `packages/phonics`.
- `packages/prompts`.
- Gitignored local generated data paths.

Out of scope:

- Product UI polish.
- Database migrations.
- OpenAI integration.

## Implementation Notes

- Prefer simple package scripts over custom task runners until the repo has a real need.
- Keep the package graph obvious: apps can depend on packages, packages should not depend on apps.
- Add source folder specs as folders are created.
- Use ASCII-only source and docs unless a file already uses non-ASCII content.

Suggested root scripts:

```text
dev         start web and server together
build       build all packages/apps
typecheck   run TypeScript checks
lint        run linting once configured
test        run tests once they exist
```

## Acceptance Criteria

- Workspace packages are discoverable by `pnpm`.
- TypeScript imports work across local packages.
- Empty or placeholder app builds can run without database access.
- Generated caches such as `data/audio-cache/` are ignored by git.

## Dependencies

- None.

## Unknowns To Revisit

- Whether to add a task runner later for parallel dev commands.
- Whether package-local test commands are enough once implementation grows.
