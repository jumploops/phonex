# Debug: Milestone 5.5 Realtime Stale Activity Context

## Environment

- Date: 2026-05-27
- Runtime mode: local adult prototype after Milestone 5.5 practice polish
- Relevant services/dependencies:
  - Browser practice UI in `apps/web/src/App.tsx`
  - Browser Realtime WebRTC client in `apps/web/src/realtimeClient.ts`
  - Activity routes in `apps/server/src/server.ts`
  - Activity lifecycle service in `apps/server/src/services/activities.ts`
  - Realtime call setup in `apps/server/src/services/realtime.ts`
  - Realtime sideband in `apps/server/src/services/sideband.ts`
  - Realtime tool dispatcher in `apps/server/src/services/realtimeTools.ts`
  - Realtime prompt/tool schemas in `packages/prompts/src/index.ts`

## Repro Steps

1. Start a local practice session.
2. Start Realtime voice.
3. Let the tutor model a simple first activity such as `m`.
4. Either:
   - use the right-arrow override to move from `m` to `a`, or
   - have the student produce the expected `m` sound and wait for the tutor to progress.
5. Observe whether the tutor talks about, plays, or checks the new activity or remains on `m`.

## Observed

- Local microphone activity now appears to be detected well enough.
- The more likely failure is that the Realtime tutor remains focused on the previous activity after the screen/backend have moved on.
- Manual arrows update the visible activity, but the tutor can still behave as if the previous sound is current.
- The tutor does not currently advance to the next activity after a successful learner attempt because no implemented completion/scoring path tells it to do that.

## Expected

- Arrows should be tester/user overrides, not the primary lesson progression path.
- When an arrow override changes the activity, the Realtime tutor should stop using stale activity context and refresh to the new active item.
- When the learner completes the current letter/combo, the tutor should be able to transition to the next deterministic activity through a backend-owned progression action.
- Backend tools should protect the active activity boundary so stale model arguments cannot move the UI or audio back to an old activity unless explicitly requested as a navigation/review action.

## Current Implementation Trace

### Manual Arrow Override Path

`App.tsx` calls:

- `advanceActivity(session.id)` from `handleNextActivity`
- `previousActivity(session.id)` from `handlePreviousActivity`

The server routes then:

- call `advanceToNextActivity` or `navigateToPreviousActivity`
- publish a browser-facing `show_activity` UI patch
- call `updateRealtimeActivityContext({ sessionId, activityLabel })`

`updateRealtimeActivityContext` only sends a sideband `session.update` with rebuilt instructions containing the new activity label. It does not:

- cancel an in-flight tutor response
- create a conversation message saying the activity changed
- force a `show_activity` or current-activity tool call
- invalidate old activity IDs already present in the tutor conversation
- mark the update as a user override that must take precedence

### Tool Activity Resolution

The Realtime tool dispatcher supports optional `activityId` on:

- `show_activity`
- `play_phonics_asset`
- `play_blend_sequence`

When the tool call includes an `activityId`, `activityResponseForTool` fetches that row and only verifies that it belongs to the same session. It does not verify that the row is still the active activity.

That means this is currently accepted:

1. Tutor previously received activity `m` with ID `act_m`.
2. User presses the right arrow; backend marks `act_m` completed and creates active `a`.
3. Tutor later calls `play_blend_sequence({ activityId: "act_m" })`.
4. Server plays/publishes the old `m` sequence because `act_m` belongs to the session.

This is likely the most concrete stale-context path.

### Tutor-Owned Progression Path

There is no current backend tool for "student completed the current activity; advance to the next activity."

Existing tools:

- `get_next_activity`: despite the name, it calls `getOrCreateCurrentActivity`, so it returns the current active activity instead of advancing.
- `show_activity`: refreshes current or specific activity.
- `play_phonics_asset`: plays one step.
- `play_blend_sequence`: models all steps for one activity.
- `save_session_event`: records a tool event/debug result but does not update activity status or session progression.
- `end_session`: ends the session.

Activity status changes to `completed` only in `advanceToNextActivity`, which is currently reached by the manual next route, not by a Realtime tool.

### Prompt Contract

The prompt says:

- the backend owns deterministic UI patches
- the tutor should use tools for product actions
- the tutor should model first with `play_blend_sequence`
- the tutor should ask the student to copy

It does not define:

- what counts as completion before Milestone 6 scoring
- which tool to call after the student succeeds
- whether the tutor should omit stale `activityId` arguments after a context update
- how to handle a user override from arrows

## Top Hypotheses

### 1. Stale `activityId` arguments are accepted by backend tools

This is the strongest implementation-level hypothesis.

The model can retain an old activity object from a previous tool result and reuse that old ID in later tool calls. The server currently treats any session-owned activity ID as valid, even if it is completed or queued. That can cause the UI/audio to be driven back to the previous activity after the user has already moved on.

Expected diagnostic signature:

- visible activity is `a`
- latest UI patch may briefly show `a`
- later tool event is `play_blend_sequence`, `play_phonics_asset`, or `show_activity`
- that tool's arguments contain the old `m` activity ID
- a subsequent UI patch/audio sequence references `m`

Current diagnostic gap: the sidepanel does not include tool `argumentsJson` or tool result activity IDs, so this may require checking `/api/sessions/:sessionId/tool-events` directly or adding sanitized tool-argument metadata to diagnostics.

### 2. `session.update` refreshes instructions but does not force a hard conversational handoff

Manual navigation sends a sideband `session.update`, but the current code does not also add a new conversation item or ask for a new response that says "the user overrode the activity; refresh now."

If the tutor is mid-response, has already planned a tool call, or is following a previous tool result, the new instructions may not be applied strongly enough or soon enough to prevent stale speech/tool use.

Expected diagnostic signature:

- manual arrow publishes `show_activity` for the new activity
- there is no immediately following Realtime tool call for `show_activity` or `get_next_activity`
- the next tutor response references the old sound without a fresh backend state fetch

### 3. There is no tutor-owned "complete and advance" action

The user expectation is that the tutor can move forward after the student completes the current item. The implementation does not yet have this lifecycle event.

The only current advancement code path is the manual next route. The `get_next_activity` tool name is misleading because it does not advance; it returns the current active item. This can make the tutor loop on the same activity even after a good attempt.

Expected diagnostic signature:

- learner produces the expected sound
- Realtime provider emits user-audio/transcript/response events
- tutor praises or asks for another try
- no tool event changes activity status to `completed`
- no `show_activity` patch for the next sequence item appears unless the user clicks the arrow

### 4. The model may be over-trusting old conversational context over backend state

Even if the server-side active row is correct, the tutor may continue with the last spoken activity because the previous tool result and spoken exchange are still in conversation history.

The prompt says the current on-screen item in instructions, but previous messages can contain more detailed, recent old context such as activity ID, label, and step labels. Without a hard refresh rule, old context can win.

Expected diagnostic signature:

- tool calls omit `activityId` and therefore use the current active backend row correctly
- but spoken tutor audio still references the old label
- no stale UI patch follows, only stale speech

### 5. App-side turn-state transitions do not currently represent "override happened"

The UI sets `waiting_for_tap` on next/previous, and the sidepanel records navigation state. But the Realtime tutor is not told that this state transition is an interruption or override.

This is related to hypothesis 2 but distinct: the browser state machine knows about local activity change, while the Realtime turn loop does not have an equivalent high-priority event.

## Diagnostics To Run Before Fixing

Use the diagnostics sidepanel and tool-events endpoint during the stale-word repro.

Capture after pressing the arrow from `m` to `a`:

- current activity ID and word from the sidepanel
- latest UI patch kind and label
- recent Realtime event types
- recent turn states
- latest tool names
- raw `/api/sessions/:sessionId/tool-events` for the session, including:
  - `toolName`
  - `argumentsJson.activityId`
  - `resultJson.activity.id`
  - `resultJson.activity.wordPlan.displayWord`
  - `createdAt` and `completedAt`

The key question is:

```text
Did a post-navigation tool call explicitly pass the old activity ID?
```

If yes, guard tool dispatch against inactive activity IDs.

If no, check whether stale behavior is only spoken response text/audio, which points toward a hard Realtime handoff/cancel/refresh problem.

## Proposed Fix Paths

### Path A: Guard active-activity tool calls

For tools that are supposed to operate on the current activity, reject or ignore a provided `activityId` if it is not the active activity for the session.

Possible behavior:

- if omitted, use current active activity
- if provided and active, use it
- if provided but stale, return current active activity plus an `agentInstruction` telling the tutor the activity changed and to continue with the active item

This is simple and prevents stale model arguments from driving old UI/audio.

### Path B: Add explicit manual override handoff

After manual next/previous navigation, sideband should send a stronger Realtime handoff than `session.update` alone.

Candidate behavior:

- cancel or suppress the old response if one is active, after verifying the exact provider event contract
- create a new conversation item saying the user overrode the activity and the current item is now `a`
- create a short response that calls `show_activity` or continues from the new active item

This is the likely fix for stale spoken guidance.

### Path C: Split current versus advance tools

Rename or replace `get_next_activity` semantics before they harden:

- `get_current_activity`: returns the active activity
- `advance_activity`: marks current complete/skipped and creates the next activity
- `show_activity`: refreshes the active activity only, unless explicitly in a review/debug mode

This would make the tutor-owned progression contract clearer.

### Path D: Add a prototype completion tool

Before Milestone 6 scoring, add a narrow tool such as `mark_current_activity_complete` or `advance_after_success` that the tutor can call after it decides the learner copied the sound well enough.

This should be treated as a prototype heuristic until real attempt scoring exists. Tool output should publish the next `show_activity` patch and instruct the tutor to model it.

### Path E: Add diagnostics for tool argument/result activity IDs

The current sidepanel is good for UI patches and Realtime event types, but it hides the key stale-ID evidence. Add sanitized metadata for recent tool arguments/results:

- requested `activityId`
- result activity ID
- result word
- tool status

Do not include raw transcripts or audio.

## Current Assessment

The issue is no longer primarily about microphone pickup. The strongest read is that we have two missing contracts:

1. Backend tools do not protect the active activity boundary from stale model-supplied activity IDs.
2. The tutor does not have a completion/advance lifecycle tool, so it has no backend-owned way to move on after a successful attempt.

The first fix should likely be an active-activity guard plus better tool-argument diagnostics. The second fix should define tutor-owned progression explicitly before Milestone 6 scoring, even if the initial completion signal is a prototype heuristic.
