# Phase 3: Validation and Big-Word Box

## Goal

Validate generated word plans and implement bounded teach-now or save-for-later behavior.

## Scope

In scope:

- generated plan validation.
- supported phoneme check.
- grapheme concatenation check.
- current-level decodability check.
- saving too-advanced words.
- UI choices for suggested alternatives.
- `explore_word` tool.

Out of scope:

- parent-facing long-term word wishlist.
- complete inappropriate-content system.
- post-v0 curriculum expansion.

## Implementation Notes

Validation should reject a generated plan if:

- graphemes do not concatenate to the normalized word
- any phoneme key is unsupported
- the word is not a real English word
- the word is not age appropriate
- the level is beyond v0 and no safe redirect exists

If rejected as too advanced, save it and offer simpler seed alternatives. The user should feel heard, but the app should stay focused.

## Acceptance Criteria

- `explore_word` handles seed, generated, too-advanced, and unsupported cases.
- Valid decodable generated words can become activities only after validation.
- Too-advanced words are saved with a reason.
- UI can show suggested alternatives.
- Tutor response comes from backend policy.

## Dependencies

- Phase 2 structured generation.
- Milestone 5 sideband tools.

## Unknowns To Revisit

- Whether any generated word should be teachable in v0 demo or all non-seed words should be redirect-only until reviewed.
- How strict the age-appropriate filter should be for adult-only prototype data.
