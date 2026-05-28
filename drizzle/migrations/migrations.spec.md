# migrations

Ordered SQL migrations applied to local Postgres.

## Files

### `0001_local_app_shell.sql`
- Purpose: Creates the Milestone 1 database tables and indexes.
- Key exports or entry points: `profiles`, `practice_sessions`, `practice_sessions_profile_id_idx`.
- Important dependencies: local Postgres.

### `0002_phonics_engine_word_card.sql`
- Purpose: Creates seed word storage and activity history for deterministic v0 progression.
- Key exports or entry points: `words`, `activities`, `activities_session_id_idx`, `activities_session_active_idx`.
- Important dependencies: `practice_sessions`.

### `0003_tts_audio_cache.sql`
- Purpose: Creates generated TTS audio cache metadata.
- Key exports or entry points: `audio_assets`, `audio_assets_kind_idx`.
- Important dependencies: local filesystem cache under `data/audio-cache/`.

### `0004_sideband_tool_events.sql`
- Purpose: Creates Realtime sideband tool call/result/failure event persistence.
- Key exports or entry points: `tool_events`, session/time index, and tool-name index.
- Important dependencies: `practice_sessions`.

### `0005_realtime_guided_progression.sql`
- Purpose: Adds the session-scoped practice state revision used by guided Realtime progression.
- Key exports or entry points: `practice_sessions.state_revision`.
- Important dependencies: `practice_sessions`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: local Postgres.
- Internal dependencies: migration runner in `apps/server/src/db/migrate.ts`.
- Important contracts: filenames are stored in `schema_migrations.version` after application; `state_revision` increments when authoritative practice state changes so Realtime tools can detect stale requests.

## TODOs / Technical Debt

- [ ] Add rollback guidance if migrations become non-trivial.
