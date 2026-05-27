# Milestone 3 Implementation Spec: TTS Audio Cache

Last updated: 2026-05-27

## Objective

Generate and cache phonics audio clips so the blend slider and Listen control can play deterministic assets instead of relying on the Realtime coach to pronounce phonemes.

## End State

- `audio_assets` table exists.
- Local file cache exists under `data/audio-cache/`.
- TTS provider module can generate audio.
- Prewarm endpoint creates required assets for a word or activity.
- Slider plays cached audio for blend steps.
- Debug dashboard shows cache hits, misses, and asset metadata.

## Phase Breakdown

- [Phase 1: Audio Asset Schema and Local Cache](./phase-1-audio-asset-schema-and-local-cache.md)
- [Phase 2: TTS Provider Integration](./phase-2-tts-provider-integration.md)
- [Phase 3: Prewarm API and Slider Playback](./phase-3-prewarm-api-and-slider-playback.md)
- [Phase 4: Audio Quality Review](./phase-4-audio-quality-review.md)

## Key Decisions

- Cache audio locally first; do not stream every playback from the provider.
- Cache by content hash over model, voice, kind, input, instructions, and app/audio plan version.
- Prefer blend and whole-word clips over isolated stop-consonant clips.
- Keep provider-specific code out of UI and phonics packages.

## Audio Asset Kinds

Start with:

```text
phoneme_demo
blend_demo
word_demo
coach_prompt
success_prompt
hint_prompt
```

For Milestone 3 acceptance, only `phoneme_demo`, `blend_demo`, and `word_demo` are required.

## Acceptance Criteria

- Prewarming `mat` creates or reuses required audio assets.
- Audio metadata is persisted in Postgres.
- Files are written under `data/audio-cache/`.
- Slider playback uses cached URLs served by the backend.
- Repeating prewarm for the same input hits the cache.
- The app can still run with existing cached files if TTS generation is temporarily unavailable.

## Revisit After This Milestone

- Decide which phoneme clips are good enough for v0.
- Replace or avoid weak stop-consonant clips.
- Decide whether to prewarm entire sessions or only current and next activities.
