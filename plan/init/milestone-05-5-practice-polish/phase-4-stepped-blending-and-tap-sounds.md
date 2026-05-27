# Phase 4: Stepped Blending And Tap Sounds

## Goal

Replace the continuous blend slider with discrete step controls and allow tapping letters/graphemes to hear current-word sounds.

## Scope

In scope:

- discrete blend step UI with visible markers/circles
- tap or click each blend step to play its cached audio
- tap or click a grapheme to play its context-dependent sound
- automated step playback/highlight sequence that Realtime can trigger
- highlight the active grapheme(s) while sound plays
- debug-visible mapping from tap target to audio asset

Out of scope:

- full keyboard/piano interaction
- broad phonics coverage beyond current word plans
- generated custom-word grapheme sound support
- long-vowel grapheme support beyond documenting the future contract

## Implementation Notes

The current continuous slider maps arbitrary values to blend steps. That creates awkward thresholds and does not match a tap-first learner flow.

Candidate UI:

```text
[letter card row]

o ----- o ----- o
s       sa      sat
```

The dots are actual discrete controls. Dragging can be deferred; tap should be the primary interaction.

For grapheme taps, do not infer sound in the React component. The current word plan or phonics engine should provide the sound descriptor. This matters for examples like short `a` in `cat` versus long `a` in `cape`.

Realtime should be able to initiate the same playback path. The intended guided demo is:

```text
highlight c  -> play /k/
highlight ca -> play short-a blend
highlight cat -> play word
```

Then the tutor asks the student to copy or tap.

## Acceptance Criteria

- [ ] Continuous slider is replaced or hidden behind discrete step controls.
- [ ] Each step has a stable visual marker and tap target.
- [ ] Tapping a step plays the matching blend step audio.
- [ ] Tapping a grapheme plays the current-word grapheme sound.
- [ ] Realtime can trigger an automated step sequence using the same playback/highlight codepath.
- [ ] UI and debug state show which step/grapheme is active.
- [ ] Missing assets produce a visible debug/fallback state.

## Dependencies

- Phase 1 audio pronunciation contract.
- Milestone 3 audio cache.
- Milestone 5 `play_phonics_asset` UI patch behavior.

## Open Questions

- Should grapheme tap audio reuse first-step assets where possible, or generate separate grapheme-context assets?
- Should automated sequence playback be represented as one `play_blend_sequence` patch/tool, or as repeated `play_phonics_asset` calls?
- Should the old slider be removed immediately or kept behind a debug-only flag during testing?
