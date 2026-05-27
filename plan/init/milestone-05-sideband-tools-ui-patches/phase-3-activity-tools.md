# Phase 3: Activity Tools

## Goal

Implement the first product tools that let the tutor operate through backend decisions.

## Scope

In scope:

- `get_next_activity`.
- `show_activity`.
- `play_phonics_asset`.
- `save_session_event`.
- `end_session`.
- prompt updates that require tool use for these actions.

Out of scope:

- `score_attempt`.
- `explore_word`.
- mastery updates.

## Implementation Notes

Tool results should include:

- domain result
- UI patch when needed
- brief tutor instruction
- debug metadata

Example result shape:

```text
activity
uiPatch
agentInstruction
debug
```

The tutor should not pronounce exact phonics assets if an audio asset exists. It should call `play_phonics_asset` and wait.

## Acceptance Criteria

- Tutor begins by calling `get_next_activity`.
- Backend-selected activity appears in UI.
- `play_phonics_asset` plays the exact cached asset and highlights matching graphemes.
- `end_session` marks the session ended.
- Tool event history is visible.

## Dependencies

- Phase 2 UI patch stream.
- Milestone 3 audio assets for `play_phonics_asset`.

## Unknowns To Revisit

- Whether `show_activity` is useful as a separate tool or should be folded into `get_next_activity`.
- Whether the tutor needs a separate `get_hint` before Milestone 6.
