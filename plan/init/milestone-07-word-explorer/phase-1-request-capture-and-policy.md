# Phase 1: Request Capture and Policy

## Goal

Persist custom word requests and define deterministic policy before adding generation.

## Scope

In scope:

- `requested_words` table.
- request normalization.
- seed word lookup.
- denylist or unsupported-content guard.
- simple alternative selection from seed words.
- manual/debug endpoint for request classification.

Out of scope:

- structured-output model call.
- generated word plans.
- broad content moderation system.

## Implementation Notes

Suggested table:

```text
requested_words
  id
  session_id
  requested_text
  normalized_word
  source
  decision
  reason
  suggested_alternatives_json
  generated_word_id
  validation_result_json
  created_at
```

Initial deterministic policy:

- if word is in seed dictionary, teach now or show existing activity
- if word is empty, non-word, or unsupported content, redirect
- if word appears too long or advanced by simple heuristics, save for later and suggest seed alternatives
- otherwise send to generation in later phase

## Acceptance Criteria

- Requests can be saved without Realtime.
- Seed word requests are recognized.
- Obvious advanced words can be saved and redirected without generation.
- Debug dashboard shows request history.

## Dependencies

- Milestone 6 stable session and activity state.

## Unknowns To Revisit

- Exact too-advanced heuristic before generation exists.
- Whether requested alternatives should be based on current skill state or fixed v0 choices.
