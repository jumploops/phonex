# Design: Realtime Guided Progression

## Context

The current Realtime tutor can hear the tester, but it can get stuck on a previous activity. The most concrete current failure is stale activity context:

- manual arrows update the backend and screen
- the sideband sends only a `session.update`
- old activity IDs remain valid tool arguments
- there is no tutor-owned "complete this and advance" tool

We do not want to start a new Realtime session for each activity. The Realtime agent should stay alive for the practice session so it can use recent history, but current lesson state must always come from the backend.

Related docs:

- [`reference/openai-realtime-prompting.md`](../reference/openai-realtime-prompting.md)
- [`debug/milestone-05-5-realtime-stale-activity.md`](../debug/milestone-05-5-realtime-stale-activity.md)
- [`plan/init/milestone-06-reading-attempt-scoring/implementation-spec.md`](../plan/init/milestone-06-reading-attempt-scoring/implementation-spec.md)

## Goals

- Keep one Realtime session per practice session.
- Let the tutor guide the learner through activity progression by calling tools.
- Make backend state the only authoritative source for current activity, phase, attempts, hints, and advancement.
- Preserve useful session history without allowing stale activity IDs or old spoken context to control current UI/audio.
- Treat learner-facing controls as overrides of the practice state machine.
- Make override handling explicit: update backend state, update browser UI, and inject a fresh current-state handoff into Realtime.
- Keep the v0 architecture simple enough to debug.

## Non-Goals

- No child-ready scoring or safety claims.
- No broad adaptive lesson planning before Milestone 6/7.
- No new Realtime session per activity.
- No prompt-only fix for state synchronization.
- No open-ended chatbot behavior outside reading practice.

## Realtime Prompting Takeaways

From the local OpenAI Realtime prompting reference:

- Prompt precision matters: define trigger, action, exception, and tool behavior clearly.
- Tool availability must match the prompt. Do not mention tools that are not actually registered.
- Conversation flow should have explicit phases, goals, and exit criteria.
- Dynamic conversation flow via `session.update` is useful for reducing model cognitive load, but it should be treated as prompt/tool scoping, not as the source of truth.
- Long sessions need structured current state and historical/background state. Current state must be clearly marked as authoritative, while previous activity history is background only.
- Tool outputs should use stable structured envelopes so the model can identify authoritative result fields and next instructions.
- Silence/background audio should have a no-op path, not force filler speech.
- Preambles should be short and purposeful; for our product, cached app audio and UI patches often matter more than spoken filler.

## Decision

Use a backend-owned practice conductor with Realtime as the voice coach.

The Realtime agent should not own activity state. It should:

- ask the backend for the current state
- call tools to model, listen, score, hint, or advance
- speak short coaching prompts based on backend tool results
- treat old activity/tool results as history, not current state

The backend should:

- own the active activity row
- own the practice phase
- own attempt/hint/advancement decisions
- reject or correct stale tool calls
- publish deterministic UI patches
- inject fresh context after manual overrides

## Resolved Decisions

- Add a simple pre-Milestone 6 `advance_after_success` tool based on the Realtime model's understanding of whether the learner completed the current activity.
- Treat `advance_after_success` as a prototype heuristic. Milestone 6 `score_attempt` will replace or absorb it with recorded attempts and backend scoring policy.
- Put `stateRevision` on the practice session row for v0. The revision is session-scoped, changes whenever the active practice state changes, and should be cheap to read from every Realtime tool.
- Do not preserve compatibility aliases while the prototype is still in flux. Replace `get_next_activity` with clearer current/progression tools and remove obsolete names as implementation changes land.
- Defer exact Realtime response cancellation/suppression events to the detailed implementation phase doc. That phase must verify the current provider event contract before choosing an event.
- Do not solve long-session compaction in this redesign. Keep history simple for now and add conversation/state compaction in a future milestone once we see real session traces.

## State Model

Add an explicit practice state snapshot that every Realtime tool can return.

Conceptual shape:

```ts
type PracticeStateSnapshot = {
  sessionId: string;
  stateRevision: number;
  currentActivity: {
    id: string;
    sequenceIndex: number;
    word: string;
    phase: "intro" | "modeling" | "awaiting_attempt" | "evaluating" | "feedback";
    status: "active";
    activeStepLabel: string | null;
    hintLevel: number;
  };
  nextExpectedAction:
    | "model_current_activity"
    | "invite_attempt"
    | "score_attempt"
    | "give_hint"
    | "advance_after_success"
    | "wait_for_student";
  recentHistory: Array<{
    activityId: string;
    word: string;
    outcome: string | null;
    status: "completed" | "skipped" | "reviewed";
  }>;
};
```

`stateRevision` is the simple stale-call guard. It increments whenever the active activity, phase, hint level, or authoritative attempt result changes.

For v0, `stateRevision` should live on the practice session row. This keeps the guard aligned with the single active practice conductor and avoids adding a separate state table before we know which Milestone 6 attempt fields need to be first-class.

## Conversation Flow

The tutor prompt should expose a compact flow with concrete exit criteria.

```text
1. Sync
   Goal: know the current authoritative activity.
   Exit: current state snapshot is available.

2. Model
   Goal: let the app play/highlight the current activity.
   Exit: model_current_activity succeeds and app audio is done.

3. Invite Attempt
   Goal: ask the learner to copy/read one short item.
   Exit: learner gives a clear attempt, asks for help, taps controls, or stays silent.

4. Evaluate
   Goal: score or classify the attempt through backend policy.
   Exit: backend returns outcome and next action.

5. Feedback
   Goal: say one short feedback line and apply the backend next action.
   Exit: hint is shown, retry is requested, or next activity is active.

6. Advance
   Goal: move to the next deterministic activity after success.
   Exit: new current state snapshot is active, then return to Model.
```

The prompt should say that previous activities are useful history but not valid for current tool calls unless a dedicated review tool says so.

## Tool Contract

Replace broad/stale-prone tools with current-state tools.

Recommended v0 tool set:

```text
get_current_activity
model_current_activity
play_current_step
record_attempt_note
advance_after_success
request_hint
wait_for_student
end_session
```

`advance_after_success` is the pre-Milestone 6 bridge: the tutor calls it when, based on the Realtime model's understanding, the learner has completed the current item well enough to move on. The backend still owns the actual state transition.

Milestone 6 should add `score_attempt` and then decide whether `advance_after_success` remains as a thin wrapper, is absorbed by scoring policy, or is removed.

### Current-Activity Rule

Current-activity tools should not accept arbitrary `activityId`.

For simple robustness:

- remove `activityId` from current tools where possible
- resolve the active activity by `sessionId` server-side
- include `stateRevision` in tool args when useful
- if the tool call is stale, return a state refresh instead of acting on stale arguments

If later we need review/history behavior, add a separate `review_activity` tool with a different contract.

### Tool Result Envelope

Every practice tool should return a stable envelope.

```json
{
  "ok": true,
  "stateRevision": 12,
  "currentState": {
    "currentActivity": {
      "id": "act_current",
      "word": "a",
      "phase": "awaiting_attempt"
    },
    "nextExpectedAction": "score_attempt"
  },
  "uiPatches": [],
  "coachDirective": "Ask the learner to try the sound once.",
  "spokenPrompt": "Your turn. Say the sound.",
  "staleRequest": false
}
```

If a stale call is detected:

```json
{
  "ok": true,
  "stateRevision": 13,
  "currentState": {
    "currentActivity": {
      "id": "act_new",
      "word": "a",
      "phase": "intro"
    },
    "nextExpectedAction": "model_current_activity"
  },
  "uiPatches": [],
  "coachDirective": "The activity changed. Continue only with the current activity.",
  "spokenPrompt": "Let's try this one.",
  "staleRequest": true
}
```

The model should follow `coachDirective` and `spokenPrompt`; the UI should follow `uiPatches`.

## Override Handling

Learner/tester controls are state-machine overrides.

Examples:

- right arrow: force advance
- left arrow: force previous/review
- tapping a letter/step: local exploration inside current activity

For next/previous arrows:

1. Browser calls backend navigation route.
2. Backend updates the active activity and increments `stateRevision`.
3. Backend publishes `show_activity` UI patch.
4. Backend sends sideband `session.update` with a compact authoritative `Current State` section.
5. Backend injects a Realtime conversation handoff that says the user overrode the activity and names the new current item.
6. If a tutor response is active, cancel or suppress the old response where the current Realtime event contract supports it. The detailed phase plan must verify the exact provider event names before implementation.
7. The next tutor action should be `get_current_activity` or `model_current_activity`, not an old activity-specific tool call.

`session.update` alone is not enough. It scopes future behavior, but it does not necessarily invalidate the model's already-planned response or old tool arguments.

## Prompt Shape

The prompt should be shorter and more explicit than the current prompt.

Recommended sections:

```text
# Role and Objective
# Speaking Style
# Authoritative State
# Conversation Flow
# Tools
# Override Handling
# Attempt and Completion Policy
# Unclear Audio and Silence
# Boundaries
```

Important rules:

- The backend state snapshot is authoritative.
- Use tools for every product action.
- Do not reuse activity IDs from older tool results.
- If backend says `staleRequest: true`, stop old guidance and follow the returned current state.
- After modeling, invite exactly one learner attempt.
- After a clear attempt, call the scoring/progression tool.
- After success, call the advancement tool or follow the scoring tool's returned next action.
- Keep spoken turns to one short sentence unless the learner asks for help.

## Long-Session Context

Use the Realtime docs' current-vs-historical structure.

`session.update` should include:

```text
## Current State
- Current activity: a
- Current activity ID: act_new
- State revision: 13
- Phase: intro
- Next safe step: model_current_activity

## Historical Context
- Completed: m
- Background only. Do not use prior activity IDs for current product actions.
```

Do not solve compaction in this redesign. For now, keep recent history simple and let backend tools provide detail when needed. Add explicit conversation/state compaction in a future milestone after we have representative session traces.

## Stale-Context Protections

Required protections:

- Active-only tool resolution for current activity tools.
- `stateRevision` stale-call detection.
- Structured stale-call tool result that refreshes current state instead of failing raw.
- Separate review/history tools if older activities need to be revisited.
- Sideband handoff after manual overrides.
- Diagnostics that show requested activity ID, resolved activity ID, result word, state revision, and stale-request status.

## Completion And Advancement

Before Milestone 6, we can add only a prototype completion path:

- tutor hears a clear correct attempt
- tutor calls `advance_after_success`
- backend marks current activity completed
- backend creates/activates next activity
- backend publishes `show_activity`
- tool result instructs tutor to model the new activity

Milestone 6 should replace the heuristic with recorded attempts and backend scoring policy.

## Diagnostics

Add diagnostic visibility before or with implementation:

- tool requested activity ID
- backend resolved activity ID
- current active activity ID
- state revision at call time
- tool result state revision
- stale request yes/no
- override event timestamp and direction
- whether sideband handoff was sent

This should be visible in the existing diagnostic sidepanel and persisted in tool events.

## Rollout Plan

1. Define shared state snapshot and tool result envelope.
2. Add active-activity guard to existing tools.
3. Replace stale-prone tool names with current-state tools; remove old aliases such as `get_next_activity` as they become unnecessary.
4. Add sanitized tool argument/result diagnostics.
5. Add override handoff: backend navigation routes inject current-state context into Realtime.
6. Rewrite prompt around conversation flow and current-state priority.
7. Add prototype `advance_after_success` completion/advance tool.
8. Run eval-style manual scripts:
   - normal `m` -> `a` progression
   - manual arrow while tutor is speaking
   - stale old activity ID tool call
   - learner taps sounds during tutor speech
   - unclear audio retry

## Open Questions

- Which exact Realtime event should we use for response cancellation/suppression during overrides? Scope and verify this in the detailed implementation phase doc.
- What is the smallest useful recent-history payload before we need explicit compaction? Defer until we have real traces.
- When Milestone 6 `score_attempt` exists, should `advance_after_success` remain as a wrapper or be removed?

## Decision Summary

The right architecture is not to restart Realtime and not to rely on prompt memory. Keep one Realtime session alive, but make the backend the practice conductor. Realtime should guide by calling current-state tools, and every product action should be validated against the backend's active activity and state revision. Manual controls are overrides that update backend state and inject a fresh current-state handoff into Realtime.
