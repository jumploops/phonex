# phonics

Deterministic phonics package for seed word plans and v0 progression helpers.

## Files

### `package.json`
- Purpose: Package manifest and exports.
- Key exports or entry points: `.`.
- Important dependencies: TypeScript, `@phonex/shared`.

### `tsconfig.json`
- Purpose: TypeScript build config for the phonics package.
- Key exports or entry points: emits `dist/`.
- Important dependencies: root `tsconfig.base.json`.

## Subfolders

### `src/` -> [`src.spec.md`](./src/src.spec.md)
- Purpose: Seed word plans and validation helpers.

## Dependencies / Contracts

- External dependencies: TypeScript.
- Internal dependencies: `@phonex/shared/phonics`.
- Important contracts: This package should remain deterministic and must not call OpenAI.

## TODOs / Technical Debt

- [ ] Revisit seed sequence size after adult testing.
