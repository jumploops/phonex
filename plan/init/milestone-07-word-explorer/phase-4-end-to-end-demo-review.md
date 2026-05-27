# Phase 4: End-to-End Demo Review

## Goal

Run the complete v0 demo loop and record what should be fixed before moving beyond prototype.

## Scope

In scope:

- Execute the validation checklist.
- Tune obvious prompt/tool issues.
- Verify debug dashboard coverage.
- Update AGENTS.md and source specs.
- Capture follow-up plan for post-v0 work.

Out of scope:

- Production hardening.
- Child testing.
- Compliance readiness.
- New curriculum levels.

## Implementation Notes

The final demo must prove:

- local app starts reliably
- deterministic activity appears
- slider audio/highlight works
- Realtime tutor stays brief
- tutor uses tools for decisions
- attempts are scored and persisted
- custom words are bounded
- adult review/debug information is inspectable

Do not treat the prototype as child-safe. Any move toward real child testing needs a separate privacy, safety, parental consent, data retention, and compliance plan.

## Acceptance Criteria

- [`../validation-checklist.md`](../validation-checklist.md) passes.
- Known weak points are documented.
- Later milestone unknowns are resolved or explicitly deferred.
- No v0 docs imply readiness for actual child use.

## Dependencies

- Phases 1 through 3.

## Unknowns To Revisit

- Whether the next phase should focus on pedagogy, voice reliability, safety/privacy, or UX polish.
- Whether to replace generated phonics audio with reviewed recordings before child testing.
