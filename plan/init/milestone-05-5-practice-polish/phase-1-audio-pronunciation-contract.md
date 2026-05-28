# Phase 1: Audio Pronunciation Contract

## Goal

Improve generated phonics audio so cached clips model the intended sound rather than the written letter name or an awkward blend.

## Scope

In scope:

- define an explicit phonics-to-audio rendering contract
- separate display labels from TTS input text
- improve `phoneme_demo` and `blend_demo` descriptors for current seed words
- bump the audio plan/cache version so old clips are not reused
- add debug visibility for display label versus TTS input
- document manual review cases

Out of scope:

- human-recorded audio
- full IPA/phonics coverage for all English spelling patterns
- Milestone 7 generated word-plan support
- long-vowel/context rules beyond what is needed for current prototype seed words

## Implementation Notes

Current examples to fix:

```text
cat: c -> ca -> cat
```

The first `c` should model the /k/ sound, not the letter name `see`.

The `ca` blend should model short-`a` CVC blending, not an isolated `cuh` or letter-name `c`.

Prefer a small sound-rendering module in `packages/phonics` over ad hoc strings in `apps/server/src/services/audio.ts`.

Working decision: keep this simple before Milestone 7. We only need better sounds for the prototype words. The source-of-truth phoneme notation is IPA on the grapheme plan. TTS input text is not the phoneme spelling; it is only a practical generation cue.

Follow-up decision after manual review: stop consonant TTS cues should not use written `uh` forms such as `tuh`, `puh`, or `kuh` because those can produce an extra vowel. Use the consonant letter as the direct cue and put the exact IPA/no-vowel rule in the instructions. This may still be imperfect with generated speech, so stop consonants remain a required manual review set before relying on them for learner scoring.

Likely output shape:

```text
displayLabel
audioInputText
audioInstructions
audioKind
debugPronunciationNote
```

The audio cache key already includes an audio plan version, so this phase should bump that version and leave old files in place.

## Acceptance Criteria

- [ ] `cat-b1` TTS input is a phonics /k/ sound, not `c`.
- [ ] `cat-b2` TTS input/instructions produce a short-`a` blend.
- [ ] `mat`, `sat`, `tap`, `pat`, `cat`, `cap`, and `map` have reviewable descriptors.
- [ ] Regenerated cache files use a new cache key.
- [ ] Debug UI or API output can show which text/instructions produced each clip.

## Dependencies

- Existing Milestone 3 audio cache.
- Existing seed word plans in `packages/phonics`.

## Open Questions

- Which mix of pseudo-phonetic text, instructions, and IPA gives the best TTS result for current seed words?
- Which words should be the required manual review set for this phase?
- Should stop consonants get separate shorter playback behavior in the UI, or only better TTS generation?
