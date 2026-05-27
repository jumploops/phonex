# Phase 2: TTS Provider Integration

## Goal

Add a backend provider module that can generate an audio clip and save it into the local cache.

## Scope

In scope:

- OpenAI client setup in the server.
- TTS provider wrapper.
- environment validation for `OPENAI_API_KEY`.
- retry-light error handling.
- cache lookup before generation.

Out of scope:

- Realtime voice.
- Streaming TTS playback.
- Human audio review tooling beyond simple debug playback.

## Implementation Notes

Keep provider details behind an interface:

```text
getOrCreateAudioAsset(input) -> AudioAsset
```

The implementation should:

1. Build the cache key.
2. Return existing metadata if present and file exists.
3. Call TTS only on cache miss.
4. Write the file.
5. Insert metadata.

Use concise instructions per asset kind. Avoid relying on TTS for perfect isolated stop consonants.

## Acceptance Criteria

- TTS generation is never called when a valid cache hit exists.
- Missing `OPENAI_API_KEY` produces a clear error only when generation is attempted.
- Generated files are playable through the asset route.
- Provider-specific code is isolated from UI components.

## Dependencies

- Phase 1 cache schema and route.

## Unknowns To Revisit

- Current best TTS model and voice must be verified before implementation.
- Whether provider output format should be mp3 or wav for browser latency and quality.
