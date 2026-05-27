# services

Domain services for adult dev profile, practice session lifecycle, and deterministic activity progression.

## Files

### `practice.ts`
- Purpose: Creates and reads the adult dev profile and practice sessions.
- Key exports or entry points: `ensureDevProfile`, `createPracticeSession`, `getPracticeSession`, `resetDevData`, serializers.
- Important dependencies: Drizzle client, `profiles`, `practiceSessions`, `activities`.

### `activities.ts`
- Purpose: Ensures seed words, creates or returns the active activity, advances the deterministic sequence, and serializes activity responses.
- Key exports or entry points: `getOrCreateCurrentActivity`, `advanceToNextActivity`, `getActivityById`, `serializeActivity`, `serializeActivityResponse`.
- Important dependencies: `@phonex/phonics`, shared phonics schemas, Drizzle client, `words`, `activities`, `practiceSessions`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres via the database client.
- Internal dependencies: database schema and deterministic seed word plans.
- Important contracts: `profile_dev_adult` is the fixed local adult tester profile ID; repeated current-activity reads return the active activity instead of duplicating it.

## TODOs / Technical Debt

- [ ] Replace fixed dev profile assumptions when real account or parent ownership exists.
