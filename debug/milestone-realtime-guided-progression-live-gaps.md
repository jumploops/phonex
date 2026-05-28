# Debug: Realtime Guided Progression Live Gaps

Date: 2026-05-27

## Environment

- OS / arch / versions: Local macOS prototype environment.
- Runtime mode: Local web app, local server, local Postgres, OpenAI Realtime sideband session.
- Relevant services/dependencies: Browser Realtime client, server sideband WebSocket, server-sent UI patch stream, backend practice state, Realtime tools, cached app audio.

## Repro Steps

1. Start a new practice session.
2. Start the Realtime voice tutor.
3. Observe the first tutor turn before saying anything.
4. Let the first modeled sequence play.
5. Say a short item such as `m`.
6. Continue through one or more guided-progression steps and watch the UI, turn-state indicator, tool events, and diagnostics.

## Observed

- On a fresh session, the tutor does not introduce itself or clearly start the activity.
- The tutor repeatedly says variants of "still loading the activity" until something eventually succeeds.
- The user appears to need to speak before the tutor really starts moving.
- The tutor often refers to "the current item" instead of naming the expected target, such as "try to say mmm."
- The tutor can progress the UI/state machine without strong evidence that the correct sound or word was said.
- Existing diagnostics show events, tools, patches, and mic energy, but they do not clearly explain why the tutor chose to wait, speak, model, or advance.

## Expected

- Starting Realtime should produce a clear, short tutor entry into the activity without requiring learner speech.
- The tutor should know and say the concrete learner-facing target for the active item.
- The tutor should model first, then invite one clear learner attempt.
- Progression should require explicit attempt evidence, even if the pre-Milestone 6 scorer is still heuristic.
- Diagnostics should expose the state-machine decision path that the app controls, while recognizing that hidden model reasoning is not available.

## Current Architecture Review

### Startup

- `apps/server/src/services/realtime.ts` creates the Realtime call with an initial `PracticeStateSnapshot`.
- `apps/server/src/services/sideband.ts` opens the sideband, sends `session.update`, then sends a start `response.create`.
- The start response says to call `get_current_activity`, then `model_current_activity`, and "Do not speak before the first tool result is available."
- The prompt in `packages/prompts/src/index.ts` also says the first conversation step is to call `get_current_activity` before speaking.

This avoids stale prompt memory, but it also means there is no deliberate learner-facing introduction. If tool timing, sideband timing, or app-audio timing is imperfect, the model has little scripted behavior except tool-first sync and may fill the gap with "loading" language.

### Modeling And Invite Handoff

- `model_current_activity` returns a `play_blend_sequence` UI patch.
- `model_current_activity` sets `createFollowupResponse: false` so the sideband does not create another assistant response after the tool result.
- The browser plays the cached app audio sequence and locally sets the turn state to `listening_for_attempt` with cue "Your turn."
- The server-side Realtime agent does not receive an explicit "app audio finished; now invite the learner" event.

This is likely a major broken handoff. The UI knows app audio finished, but the Realtime sideband does not. The prompt says "after app audio, wait for exactly one learner attempt," but the model has no authoritative event that app audio actually ended. The result is a silent or ambiguous gap where the learner sees "Your turn" but the voice tutor may not explicitly say what to do next.

### Current Item Knowledge

- `PracticeStateSnapshot.currentActivity` includes `word`, `activeStepId`, and `activeStepLabel`.
- `practiceState.ts` always uses the first blend step as the active step.
- The snapshot does not include a learner-facing target like `expectedAttemptLabel`, `speechCue`, `phonicsCue`, or `coachPrompt`.
- Tool results mostly return `spokenPrompt: null`; `get_current_activity` and `model_current_activity` do not provide a concrete phrase for the tutor to say.
- The prompt tells the tutor not to pronounce exact phonics assets itself.

The model technically has labels like `m` or `mat`, but it is not being given an explicit safe learner-facing phrase such as "Say mmm" or "Try mat." Because exact phonics pronunciation is also constrained, the model falls back to generic wording like "current item."

### Advancement

- `advance_after_success` is intentionally a pre-Milestone 6 prototype heuristic.
- The tool only requires `reason`; it does not require captured attempt text, expected target, confidence, or any structured outcome.
- The backend checks `stateRevision` but otherwise trusts that the model correctly judged success.
- `record_attempt_note` is diagnostic only and is not required before advancement.

This explains premature progression. The backend prevents stale-state writes, but it does not yet prevent weak or guessed success judgments.

### State And Phase

- Activities store a broad `phase`, but the guided loop does not consistently update it through `modeling`, `awaiting_attempt`, `evaluating`, and `feedback`.
- `PracticeTurnState` in the browser gives the UI a useful local status, but that status is not an authoritative backend state shared back to Realtime.
- `nextExpectedAction` is passed in snapshots, but it is computed per tool call rather than persisted as a single conductor state.

The result is two loosely connected state machines: browser turn state for local presentation, and backend snapshots for tools. Realtime sees the latter but misses some key local transitions.

### Diagnostics

Current diagnostics are helpful for raw events:

- Realtime data-channel event summaries.
- Tool event arguments and summarized results.
- UI patch history.
- Browser turn-state history.
- Local mic energy.

The missing diagnostic layer is the sideband/conductor decision trail:

- why each `response.create` was sent
- whether a response was suppressed after a tool and why
- what `coachDirective`, `spokenPrompt`, `staleRequest`, and `nextExpectedAction` were for each tool result
- whether app audio finished before the tutor expected a learner attempt
- what evidence the tutor supplied before calling `advance_after_success`

We cannot and should not log hidden model chain-of-thought. We can log the explicit instructions, tool results, state snapshots, and structured decisions that our app controls.

## Top Hypotheses

1. **Startup is over-constrained into a tool-only first turn.**
   The prompt and start response both require tool sync before speech, and there is no short intro path once state is available. If the first tool chain takes time or suppresses follow-up, the tester hears "loading" instead of a coherent opening.

2. **The app-audio completion event is local-only.**
   The browser knows when `play_blend_sequence` is done, but the sideband does not. Since `model_current_activity` suppresses follow-up responses, the tutor may never get an explicit chance to invite the learner after modeling.

3. **The current-state snapshot is not learner-facing enough.**
   `word` and `activeStepLabel` are implementation labels, not coaching copy. The Realtime model needs explicit fields such as `expectedAttempt`, `spokenCue`, or `learnerPrompt` so it can say "try mmm" without improvising phonics.

4. **`advance_after_success` is too permissive.**
   The tool allows progression with only a free-text reason. That is acceptable as a temporary bridge only if diagnostics show strong evidence; currently the tool contract does not enforce or expose enough evidence.

5. **The conductor state is split across browser, backend, and model memory.**
   Backend state is authoritative for activity, while browser state is authoritative for app audio timing. Realtime gets state snapshots and events, but not the full phase transition story.

6. **Diagnostics are observability of events, not observability of decisions.**
   The logs can show what happened, but not whether the sideband expected silence, a tool follow-up, an invite, a wait, or advancement.

## Proposed Fix Direction

This should be fixed as a workflow/conductor issue, not as a prompt-only issue.

1. Add explicit learner-facing target fields to the practice state snapshot.
   - Examples: `expectedAttemptLabel`, `expectedAttemptCue`, `learnerPrompt`, `targetKind`.
   - For v0 seed words, keep this simple and deterministic.

2. Add an explicit post-modeling handoff from browser to backend/sideband.
   - Browser should notify when app audio finishes.
   - Sideband should then create the next response with the current revision and a concrete invite prompt.
   - This avoids speaking over app audio without leaving the tutor unaware that audio ended.

3. Make startup a defined mini-flow.
   - Start with backend sync.
   - Allow one short intro once current state is available.
   - Model the first item.
   - Invite the learner using the concrete learner-facing target.

4. Tighten `advance_after_success` until Milestone 6 scoring exists.
   - Require structured evidence fields such as `expected`, `heard`, `match`, and `confidenceLabel`.
   - Consider requiring `record_attempt_note` first, or merge the evidence into `advance_after_success`.
   - Log every model-judged advancement with enough information to audit it.

5. Promote turn/phase transitions into backend-visible conductor state.
   - At minimum, represent `modeling`, `awaiting_attempt`, `evaluating`, and `feedback` in snapshots.
   - Avoid relying only on browser-local `PracticeTurnState` for transitions the tutor needs to understand.

6. Upgrade diagnostics around decisions.
   - Add sideband debug events for start response, override handoff, response cancellation, follow-up response creation, and follow-up suppression.
   - Include compact tool result summaries in the diagnostics payload: `coachDirective`, `spokenPrompt`, `nextExpectedAction`, `staleRequest`, `stateRevision`, and relevant debug fields.
   - Add a visible "conductor trace" section that is copyable with the rest of diagnostics.

## Open Questions

- Should the post-modeling handoff be a new browser-to-server client event endpoint, a Realtime tool call, or a `set_turn_state` UI patch loopback?
- Should the first session intro happen before app audio modeling, after `get_current_activity`, or after the first model sequence?
- What exact v0 fields should represent learner-facing pronunciation without asking the Realtime voice to generate the phonics asset itself?
- Should auto-advance be disabled by default until structured attempt evidence is in place?
- How much of `PracticeTurnState` should become persisted backend conductor state versus transient UI state?

## Immediate Validation Script For The Next Fix

1. Start a new session and start voice.
2. Confirm the first audible tutor line is not "still loading."
3. Confirm the tutor names the target item before the learner speaks.
4. Confirm app audio plays without tutor overlap.
5. Confirm the tutor invites one attempt after app audio ends.
6. Say an intentionally wrong sound and confirm no advancement happens.
7. Say the expected sound and confirm the advancement event includes structured evidence.
8. Copy diagnostics and verify the conductor trace explains each transition.
