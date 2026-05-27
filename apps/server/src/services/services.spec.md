# services

Domain services for adult dev profile and practice session lifecycle.

## Files

### `practice.ts`
- Purpose: Creates and reads the adult dev profile and practice sessions.
- Key exports or entry points: `ensureDevProfile`, `createPracticeSession`, `getPracticeSession`, `resetDevData`, serializers.
- Important dependencies: Drizzle client, `profiles`, `practiceSessions`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres via the database client.
- Internal dependencies: database schema.
- Important contracts: `profile_dev_adult` is the fixed local adult tester profile ID.

## TODOs / Technical Debt

- [ ] Replace fixed dev profile assumptions when real account or parent ownership exists.
