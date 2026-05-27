# Milestone 7 Implementation Spec: Word Explorer

Last updated: 2026-05-27

## Objective

Add bounded custom word requests so the adult tester can ask to try a word and the app can either teach it now, redirect to easier decodable alternatives, or save it for later.

This milestone completes the v0 product demo loop.

## End State

- `requested_words` table exists.
- `explore_word` tool exists.
- Seed words are recognized deterministically.
- Unknown words can be processed through structured word-plan generation.
- Generated plans are validated before use.
- Advanced or unsupported words are saved and redirected.
- UI can show suggested choices.
- Debug dashboard shows requested word decisions and validation details.
- Full v0 demo script passes.

## Phase Breakdown

- [Phase 1: Request Capture and Policy](./phase-1-request-capture-and-policy.md)
- [Phase 2: Structured Word-Plan Generation](./phase-2-structured-word-plan-generation.md)
- [Phase 3: Validation and Big-Word Box](./phase-3-validation-and-big-word-box.md)
- [Phase 4: End-to-End Demo Review](./phase-4-end-to-end-demo-review.md)

## Key Decisions

- Curiosity is acknowledged, but curriculum stays bounded.
- Seed word lookup comes before LLM generation.
- Generated word plans are never trusted without validation.
- Too-advanced words are saved for adult review and redirected to simpler options.
- The tutor never decides word appropriateness without the backend.

## Decisions Returned by `explore_word`

```text
teach_now
too_advanced
unsupported
already_in_sequence
needs_adult_review
```

## Acceptance Criteria

- Adult says, "Can I try dinosaur?"
- Tutor calls `explore_word`.
- Backend classifies the request.
- Backend either creates a validated plan or saves the word as too advanced.
- Tutor responds briefly and offers bounded choices.
- Debug dashboard shows the request, decision, reason, generated plan if any, and validation result.

## Revisit After This Milestone

- Review common requested words and tighten supported patterns.
- Decide whether generated plans should be allowed in the active teaching flow or only in debug mode for v0.
- Decide what follow-up plan is needed before any real child use.
