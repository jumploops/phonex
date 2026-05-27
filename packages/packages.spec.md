# packages

Internal shared libraries used by apps.

## Files

This folder currently contains package subfolders only.

## Subfolders

### `shared/` -> [`shared.spec.md`](./shared/shared.spec.md)
- Purpose: Shared API schemas and TypeScript types.

### `phonics/` -> [`phonics.spec.md`](./phonics/phonics.spec.md)
- Purpose: Deterministic seed word plans and v0 phonics progression helpers.

### `prompts/` -> [`prompts.spec.md`](./prompts/prompts.spec.md)
- Purpose: Placeholder package for Realtime and structured-output prompts added in later milestones.

## Dependencies / Contracts

- External dependencies: TypeScript.
- Internal dependencies: Apps import packages through workspace dependencies.
- Important contracts: Packages should remain app-independent.

## TODOs / Technical Debt

- [ ] Fill `prompts` with real contracts in later milestones.
