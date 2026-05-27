# Milestone 5 Implementation Spec: Sideband Tools + UI Patches

Last updated: 2026-05-27

## Objective

Move from a free-speaking Realtime tutor to a tool-controlled reading coach. The backend should handle activity selection, phonics playback requests, UI changes, and session events through explicit tools and deterministic UI patches.

## End State

- Backend opens a sideband control connection for each Realtime call.
- Tool schemas are registered server-side.
- Tool dispatcher executes backend-owned logic.
- Tool calls and results are persisted.
- Browser receives UI patches over SSE.
- Tutor starts the session by calling `get_next_activity`.
- Tutor requests exact phonics assets through `play_phonics_asset` instead of improvising sounds.

## Phase Breakdown

- [Phase 1: Sideband Connection and Dispatcher](./phase-1-sideband-connection-and-dispatcher.md)
- [Phase 2: UI Patch SSE Stream](./phase-2-ui-patch-sse-stream.md)
- [Phase 3: Activity Tools](./phase-3-activity-tools.md)
- [Phase 4: Tool Loop Hardening](./phase-4-tool-loop-hardening.md)

## Key Decisions

- All product decisions remain server-owned.
- SSE is the v0 UI patch transport because it is simpler than adding another bidirectional socket.
- Tool outputs may include both a machine UI patch and a short instruction for the tutor.
- Persist tool events early to make prompt and tool behavior debuggable.

## Initial Tool Set

Required in this milestone:

```text
get_next_activity
show_activity
play_phonics_asset
save_session_event
end_session
```

Deferred to later milestones:

```text
score_attempt
get_hint
explore_word
```

## Acceptance Criteria

- Realtime tutor calls `get_next_activity` at session start.
- Backend selects the current deterministic activity.
- Browser receives a `show_activity` patch.
- Tutor introduces the activity briefly based on tool output.
- Tutor can request a cached audio asset and the UI plays/highlights it.
- Tool events are visible in the debug dashboard.

## Revisit After This Milestone

- Verify current sideband event names and function-call output flow.
- Decide whether SSE is still sufficient once scoring and custom word requests are added.
- Simplify or split tools if the tutor misuses broad tools.
