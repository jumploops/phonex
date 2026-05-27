# Phase 3: Tutor Prompt and Session Config

## Goal

Define the first Realtime tutor behavior without backend tools.

## Scope

In scope:

- Prompt builder in `packages/prompts`.
- Realtime session config builder.
- adult-test profile context.
- short response rules.
- reading-only guardrails.

Out of scope:

- Function tools.
- Custom word decisions.
- Scoring.
- Production child safety review.

## Implementation Notes

The tutor should:

- stay inside reading practice
- use one short sentence most turns
- avoid asking for personal information
- avoid giving long phonics lectures
- avoid claiming progress or mastery
- tell the user that the app screen has the practice controls

Because there are no tools yet, the tutor should not be allowed to make lesson decisions. It can greet, respond briefly, and invite the tester to use the on-screen controls.

## Acceptance Criteria

- Tutor greeting is brief.
- Tutor does not enter open-ended chat during normal testing.
- Prompt and session config are easy to update independently.

## Dependencies

- Phase 2 Realtime call endpoint.

## Unknowns To Revisit

- Current best Realtime model and voice must be verified during implementation.
- The prompt will likely be revised after tool behavior exists.
