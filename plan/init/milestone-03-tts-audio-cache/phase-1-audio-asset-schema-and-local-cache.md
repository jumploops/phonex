# Phase 1: Audio Asset Schema and Local Cache

## Goal

Create persistent metadata and local file storage for generated audio assets.

## Scope

In scope:

- `audio_assets` table.
- cache key helper.
- file path helper.
- backend route to serve an asset by ID.
- gitignore rules for generated audio files.

Out of scope:

- Calling TTS provider.
- Audio duration extraction unless it is trivial.
- CDN or object storage.

## Implementation Notes

Suggested table:

```text
audio_assets
  id
  cache_key
  kind
  model
  voice
  input_text
  instructions
  file_path
  mime_type
  duration_ms
  created_at
```

Use a stable cache layout:

```text
data/audio-cache/<first-two-hash-chars>/<cache-key>.mp3
```

Never store generated binary audio in git.

## Acceptance Criteria

- Cache keys are deterministic.
- Duplicate metadata rows are prevented by unique cache key.
- Backend can serve an existing cached file.
- Missing files return a clear local error.

## Dependencies

- Milestone 2 word plans and blend steps.

## Unknowns To Revisit

- Whether to store duration during generation or compute it lazily later.
- Whether cache invalidation needs a separate audio plan version field.
