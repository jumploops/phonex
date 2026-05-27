# Phase 1: Shared Contracts and Seed Word Plans

## Goal

Define the shared contracts that the backend, frontend, phonics package, and later OpenAI tools will use.

## Scope

In scope:

- `WordPlan` type and schema.
- `GraphemePlan` type and schema.
- `BlendStep` type and schema.
- activity type and schema.
- seed word dictionary.
- supported phoneme keys for v0.

Out of scope:

- Generated word plans.
- TTS asset generation.
- Attempt scoring.

## Implementation Notes

The seed plan should be boring and explicit. Each seed word should include:

- normalized word
- display word
- level
- decodable flag
- graphemes
- blend steps
- required skills
- introduced skills
- teaching notes where useful

Use stable IDs inside each word plan so UI highlighting and audio assets can reference steps predictably.

## Acceptance Criteria

- TypeScript and Zod agree on the same contracts.
- Seed plans validate at startup or test time.
- Grapheme text concatenates to the normalized word for every seed plan.
- Unsupported phoneme keys fail validation.

## Dependencies

- Milestone 1 complete.

## Unknowns To Revisit

- Whether IPA should be required for every v0 grapheme or allowed to be empty for implementation speed.
- Whether `sam` should display as `Sam` or stay lowercase for the initial prototype.
