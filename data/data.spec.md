# data

Local generated runtime data for development.

## Files

### `data.spec.md`
- Purpose: Current-state spec for generated local runtime data.
- Key exports or entry points: documents cache contracts and generated-file policy.
- Important dependencies: repository documentation workflow.

## Subfolders

### `audio-cache/` -> [`audio-cache.spec.md`](./audio-cache/audio-cache.spec.md)
- Purpose: Ignored local generated TTS audio cache served by the backend.


## Dependencies / Contracts

- External dependencies: local filesystem.
- Internal dependencies: server audio cache service and `audio_assets` table.
- Important contracts: generated audio cache files are ignored by git.

## TODOs / Technical Debt

- [ ] Add cache cleanup guidance if local generated audio becomes large.
