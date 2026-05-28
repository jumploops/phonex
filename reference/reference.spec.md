# reference

Source reference documents for product direction and initial v0 scope.

## Files

### `product-spec.md`
- Purpose: Product requirements, principles, scope, and success criteria.
- Key exports or entry points: adult-only prototype boundary, phonics-first principles, core experience.
- Important dependencies: None.

### `init-v0-plan.md`
- Purpose: Original v0 scope proposal used to derive the phased implementation plan.
- Key exports or entry points: recommended stack, architecture, data model, tools, milestones.
- Important dependencies: OpenAI documentation links captured at authoring time.

### `openai-realtime-prompting.md`
- Purpose: Local copy of OpenAI Realtime prompting guidance used for Realtime tutor design decisions.
- Key exports or entry points: prompt structure, tool behavior, conversation flow, dynamic session updates, long-session state guidance, and unclear-audio handling.
- Important dependencies: OpenAI Realtime API documentation.

## Subfolders

No child folders.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: `plan/init/` and `design/` derive execution details from these references.
- Important contracts: Reference docs are source material, not current-state implementation specs.

## TODOs / Technical Debt

- [ ] Revisit reference assumptions when provider APIs are verified in later milestones.
