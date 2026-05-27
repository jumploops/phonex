# Phase 2: Structured Word-Plan Generation

## Goal

Generate candidate word plans for unknown requested words using a structured-output model call.

## Scope

In scope:

- provider wrapper for structured word-plan generation.
- JSON schema for generated plans.
- prompt for adult-tested phonics classification.
- persistence of generated candidate data.
- debug endpoint to generate/check a word plan.

Out of scope:

- automatically trusting generated output.
- expanding the core curriculum.
- generation for seed words.

## Implementation Notes

The generated output should include:

- normalized word
- display word
- real-word flag
- age-appropriate flag
- estimated level
- decodable-for-current-level flag
- graphemes
- adult explanation
- child-friendly redirect
- suggested alternatives

The provider module should be isolated so model and API details can change without touching `packages/phonics`.

## Acceptance Criteria

- Unknown request can produce structured JSON.
- Invalid provider response fails clearly.
- Generated output is stored for debug review.
- No generated plan enters active practice until Phase 3 validation accepts it.

## Dependencies

- Phase 1 request capture.

## Unknowns To Revisit

- Current best structured-output model and API payload must be verified during implementation.
- Whether generation should be disabled by default when no OpenAI key is configured.
