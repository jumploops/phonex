# src

Source for deterministic seed word plans and v0 phonics helpers.

## Files

### `index.ts`
- Purpose: Defines supported v0 graphemes, seed word plans, seed sequence, and validation helpers.
- Key exports or entry points: `seedWordSequence`, `seedWordPlans`, `seedWordPlanByNormalized`, `getSeedWordPlanByIndex`, `validateSeedWordPlans`.
- Important dependencies: `@phonex/shared/phonics`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: shared phonics schemas.
- Important contracts: Future phonics logic must remain deterministic and local.

## TODOs / Technical Debt

- [ ] Add adaptive branching only after scoring evidence exists.
