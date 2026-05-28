# src

Source for deterministic seed word plans and v0 phonics helpers.

## Files

### `index.ts`
- Purpose: Defines supported v0 graphemes, seed word plans, seed sequence, audio render targets, and validation helpers.
- Key exports or entry points: `seedWordSequence`, `seedWordPlans`, `seedWordPlanByNormalized`, `getSeedWordPlanByIndex`, `audioRenderTargetsForWordPlan`, `audioRenderTargetForBlendStep`, `audioRenderTargetForGrapheme`, `validateSeedWordPlans`.
- Important dependencies: `@phonex/shared/phonics`.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: shared phonics schemas.
- Important contracts: Future phonics logic must remain deterministic and local; IPA on each grapheme is the phoneme notation source of truth; display labels are separate from TTS input/instructions so prototype audio can model phonics sounds instead of letter names; direct phoneme TTS input is only a generation cue and must not be treated as the phoneme spelling; stop-consonant cues avoid written `uh` forms and rely on instructions to forbid trailing vowels; phoneme instructions should be brief enough to satisfy server-side duration guardrails.

## TODOs / Technical Debt

- [ ] Add adaptive branching only after scoring evidence exists.
