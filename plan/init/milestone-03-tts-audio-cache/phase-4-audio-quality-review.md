# Phase 4: Audio Quality Review

## Goal

Evaluate whether generated phonics audio is good enough for the prototype loop and document any workarounds.

## Scope

In scope:

- Manual review of seed audio clips.
- Notes on weak phoneme clips.
- Adjusted asset generation instructions.
- Decision on which clips to avoid in UI.
- Debug dashboard section for audio assets.

Out of scope:

- Expert phonics review.
- Human-recorded replacement library.
- Child testing.

## Implementation Notes

Review at least:

```text
m
s
a
am
at
ma
mat
sat
cat
tap
```

For stop consonants such as `t`, `p`, `c`, `b`, and `d`, prefer blends or whole words if isolated output adds a schwa.

Initial implementation caveats:

- TTS generation uses `gpt-4o-mini-tts` with the configured voice and concise per-step instructions.
- Continuous phonemes use stretched input text such as `mmmm`; stop consonants still need manual review because they may add an unintended vowel.
- The UI plays cached step assets when present and falls back to a short synthetic tone if generation is unavailable or a step has not been prewarmed yet.
- The debug panel exposes generated clips with browser audio controls for adult review.

## Acceptance Criteria

- Audio caveats are documented for the next milestone.
- UI avoids clips that are clearly misleading.
- Debug dashboard can play or link to cached assets for review.

## Dependencies

- Phase 3 prewarm and playback.

## Unknowns To Revisit

- Whether v0 needs a small checked-in placeholder audio set for demos without OpenAI.
- Whether a future human-recorded library should become a separate post-v0 milestone.
