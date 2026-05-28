# Phase 2: Current-State Tools And Stale Guards

## Goal

Replace stale-prone activity-specific Realtime tools with current-state tools that cannot drive the UI back to old activities.

## Scope

In scope:

- replace `get_next_activity` with `get_current_activity`
- replace or narrow `play_blend_sequence` into `model_current_activity`
- replace or narrow `play_phonics_asset` into `play_current_step`
- add active activity guard and stale request handling
- return stable tool result envelopes
- remove obsolete tool names and prompt references as they become unnecessary

Out of scope:

- `advance_after_success`
- override handoff
- scoring attempts

## Implementation Notes

Current-state tools should resolve the active activity by `sessionId` server-side. Avoid accepting arbitrary `activityId`.

Recommended tools for this phase:

```text
get_current_activity
model_current_activity
play_current_step
record_attempt_note
request_hint
wait_for_student
end_session
```

`record_attempt_note` is not scoring. It is a lightweight debug/prototype event if needed.

Stale guard behavior:

- if a tool omits state revision, allow it but return the current revision
- if a tool includes an old revision, do not perform stale side effects
- return `staleRequest: true`, current state, and a coach directive to refresh

During transition, if any old activity-ID based code remains, guard it:

- old ID belongs to active activity: allow
- old ID belongs to session but is not active: do not play/show old content; return current state refresh
- old ID belongs to another session: fail safely

## Acceptance Criteria

- [x] Tool schemas expose current-state tool names.
- [x] Prompt/tool list no longer includes `get_next_activity`.
- [x] Current model/play tools do not require arbitrary `activityId`.
- [x] Stale activity ID cannot publish old `show_activity`, `play_audio_and_highlight`, or `play_blend_sequence` patches.
- [x] Tool results include state revision, current state, coach directive, and stale request flag.
- [x] Tool events persist enough data to diagnose requested versus resolved state.

## Dependencies

- Phase 1 state snapshot and revision helpers.
- Existing tool event persistence.

## Open Questions

- Should `play_current_step` accept a step label, step ID, or semantic step enum?
- Should `request_hint` publish a UI patch in this milestone, or only return a coach directive until scoring exists?
