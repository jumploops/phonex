# Debug: Short A TTS Reads Cue

## Environment

- Date: 2026-05-27
- Runtime mode: local prototype with cached OpenAI TTS audio assets.
- Relevant services/dependencies: `packages/phonics/src/index.ts`, `apps/server/src/services/audio.ts`, local `audio_assets` metadata, generated files under `data/audio-cache`.

## Repro Steps

1. Start or load a practice session.
2. Navigate to the single-letter `a` activity.
3. Play the generated practice sound.

## Observed

- The generated `a` clip says "a as in mat".
- This is not learner-appropriate for a phoneme demo because the clip should model only the target sound.

## Expected

- The `a` phoneme clip should produce only a brief short-a sound, roughly "ahh".
- The clip should not say the letter name, the word `mat`, "as in", or any explanation.

## Findings

- `PHONEME_TTS_INPUTS.AE` currently passes `a as in mat` as the direct TTS input.
- Server audio cache keys include the input text and instructions, so changing the render target should naturally avoid reusing the old cached asset for future prewarm calls.
- The duration guardrails catch overlong clips, but they do not detect semantically wrong clips that speak the cue text.

## Hypothesis

The TTS provider is treating the direct input text as content to say, while the current instructions are not strong enough to force it to treat the phrase only as a pronunciation cue.

## Proposed Fix

- Change the direct short-a TTS input from an explanatory phrase to a sound-like cue.
- Strengthen vowel instructions to forbid cue words and explanations.
- Keep this scoped to the v0 seed phonics renderer rather than adding a broad pronunciation engine before Milestone 7.

## Validation

- Confirm the `a` audio render target input text no longer contains `as in`.
- Re-run typecheck/build checks.
- Regenerate or prewarm the `a` audio asset and manually verify it says only the short-a sound.
