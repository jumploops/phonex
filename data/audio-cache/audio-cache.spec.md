# audio-cache

Local generated TTS audio files for the adult-tested prototype.

## Files

Generated MP3 files are stored below hash-prefix folders:

```text
data/audio-cache/<first-two-cache-key-chars>/<cache-key>.mp3
```

These generated files are ignored by git. The backend persists metadata in the
`audio_assets` table and serves files through `GET /api/audio-assets/:audioAssetId`.

## Subfolders

Generated hash-prefix subfolders are not documented individually.

## Dependencies / Contracts

- External dependencies: local filesystem, OpenAI TTS only for cache misses.
- Internal dependencies: `apps/server/src/services/audio.ts`, `audio_assets`.
- Important contracts: cache keys are deterministic over model, voice, kind, input text, instructions, response format, and audio plan version; generated clips are measured server-side and must satisfy kind-specific duration limits before metadata is inserted.

## TODOs / Technical Debt

- [ ] Add a cleanup or invalidation workflow if the cache grows large during adult testing.
- [ ] Revisit duration limits after manual review of regenerated seed-word clips.
