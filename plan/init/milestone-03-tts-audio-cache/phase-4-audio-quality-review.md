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

## Acceptance Criteria

- Audio caveats are documented for the next milestone.
- UI avoids clips that are clearly misleading.
- Debug dashboard can play or link to cached assets for review.

## Dependencies

- Phase 3 prewarm and playback.

## Unknowns To Revisit

- Whether v0 needs a small checked-in placeholder audio set for demos without OpenAI.
- Whether a future human-recorded library should become a separate post-v0 milestone.
