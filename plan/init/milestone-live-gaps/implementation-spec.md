# Implementation Spec: Realtime Live Gaps

Last updated: 2026-05-27

## Context

This milestone follows the guided-progression implementation and addresses live testing gaps where the Realtime tutor technically has backend state, but the learner experience still feels unclear and brittle.

Related docs:

- [`debug/milestone-realtime-guided-progression-live-gaps.md`](../../../debug/milestone-realtime-guided-progression-live-gaps.md)
- [`debug/realtime-startup-listening-state.md`](../../../debug/realtime-startup-listening-state.md)
- [`debug/realtime-mixed-response-tool-output-failure.md`](../../../debug/realtime-mixed-response-tool-output-failure.md)
- [`design/realtime-guided-progression.md`](../../../design/realtime-guided-progression.md)
- [`plan/init/milestone-realtime-guided-progression/implementation-spec.md`](../milestone-realtime-guided-progression/implementation-spec.md)
- [`reference/openai-realtime-prompting.md`](../../../reference/openai-realtime-prompting.md)

## Objective

Make the guided Realtime loop understandable and inspectable enough to continue toward Milestone 6 scoring.

End state:

- A new Realtime session starts with a clear short tutor intro and does not require the learner to speak first.
- The tutor names the concrete learner-facing target, such as "try mmm," instead of saying only "the current item."
- App-owned audio/highlighting has an explicit completion handoff back to the conductor.
- The tutor no longer waits for audio tools to "load" when the site/backend already has ready audio assets.
- Prototype advancement requires structured attempt evidence and does not progress from vague model confidence alone.
- The tutor expects the learner to repeat the target sound 2-3 times before moving on, while full repetition policy remains a future scoring/progression concern.
- Diagnostics expose the conductor decision path: startup, audio readiness, app-audio completion, invite, attempt evidence, repeat count, and advancement.
- The primary guided flow does not require a learner tap after startup; `waiting_for_tap` remains a manual/voice-off fallback state only.

## Non-Goals

- No production-grade child speech scoring.
- No claim of mastery after 2-3 repeats.
- No full Milestone 6 attempt persistence, skill-state policy, or scoring model.
- No new Realtime session per activity.
- No broad curriculum changes.
- No open-ended tutoring outside the current activity.

## Phase Breakdown

1. [Phase 0: Baseline Trace And Contract Check](./phase-0-baseline-trace-and-contract-check.md)
2. [Phase 1: Learner-Facing State Contract](./phase-1-learner-facing-state-contract.md)
3. [Phase 2: Audio Readiness And Post-Model Handoff](./phase-2-audio-readiness-and-post-model-handoff.md)
4. [Phase 3: Startup And Prompt Flow](./phase-3-startup-and-prompt-flow.md)
5. [Phase 4: Attempt Evidence And Repeat Policy](./phase-4-attempt-evidence-and-repeat-policy.md)
6. [Phase 5: Conductor Diagnostics And Validation](./phase-5-conductor-diagnostics-and-validation.md)
7. [Phase 6: Startup Readiness And Guided Listening](./phase-6-startup-readiness-and-guided-listening.md)
8. [Phase 7: Continuous Agent And Conductor Actions](./phase-7-continuous-agent-and-conductor-actions.md)

## Proposed Architecture

Keep the backend as the practice conductor, but make the conductor phases explicit enough for both the Realtime tutor and diagnostics.

The conductor should expose:

- current activity and state revision
- learner-facing target phrase
- expected attempt cue
- audio readiness for the current sequence
- current turn phase
- repeat count target and observed attempts
- next expected action

Realtime should not infer these from raw UI labels. It should follow tool results and conductor handoffs.

The browser should notify the backend when app-owned audio starts, finishes, or fails. Browser-local turn state is still useful for display, but Realtime needs a backend-visible handoff before it can reliably invite the learner.

## Core Contracts

### Learner-Facing Target

Add deterministic fields to the current state snapshot and tool results.

Conceptual shape:

```ts
type LearnerTarget = {
  kind: "phoneme" | "blend" | "word";
  display: string;
  expectedAttemptCue: string;
  learnerPrompt: string;
  repeatTarget: number;
  completedRepeats: number;
};
```

For v0 seed content, this can be generated from the existing word plan and audio render-target logic. It does not need long-vowel or generalized phonics rules before Milestone 7.

### Audio Readiness

Separate three states that are currently blurred together:

- audio assets are ready in the backend/cache
- app audio is currently playing in the browser
- the Realtime tutor is waiting to invite the learner

The tutor should not say or imply that audio is still loading if the backend returned ready asset URLs or the browser already has them loaded. If audio generation fails, that should be surfaced as a tool/app error, not conversational filler.

### Post-Model Handoff

After `play_blend_sequence`, the browser should report completion back to the backend. The sideband should then create the next Realtime response with a concrete invite and the latest state revision.

This keeps the tutor quiet during app audio without leaving it unaware that the learner's turn has started.

### Attempt Evidence

`advance_after_success` should stop accepting only a free-text reason.

Before Milestone 6 scoring, require at least:

```ts
type PrototypeAttemptEvidence = {
  expected: string;
  heard: string;
  confidenceLabel: "clear" | "partial" | "unclear";
  matchedExpected: boolean;
  repeatNumber: number;
};
```

This is still model-judged and prototype-only, but it gives diagnostics enough structure to audit advancement decisions.

### Repeat Policy

For the live prototype, the tutor should ask the learner to repeat the target 2-3 times before moving on.

Simple v0 rule:

- require 2 clear matching repeats before auto-advance
- ask for a third repeat when one attempt was partial or unclear
- do not claim mastery

Milestone 6 should replace this with proper attempt persistence, scoring policy, and skill-state updates.

## Impacted Contracts

- [ ] Shared API schemas: practice state snapshot, learner target, audio readiness, attempt evidence.
- [ ] Realtime tools: tool result envelope, `advance_after_success` args, possible client event endpoint/tool for app-audio completion.
- [ ] Prompt: startup flow, invite wording, audio readiness behavior, repeat policy.
- [ ] Browser: app-audio lifecycle reporting and diagnostics payload.
- [ ] Server sideband: response lifecycle trace and post-model response creation.
- [ ] Guided turn state: voice startup readiness, post-invite listening transition, and legacy `waiting_for_tap` boundaries.
- [ ] Continuous Realtime wait behavior: no-op wait tool, silence/background audio handling, and conductor-owned app-audio actions.
- [ ] Specs: server services, shared API, prompt package, web source, and this plan folder.

## Risks And Mitigations

- Risk: Adding more state fields creates dead code before Milestone 6.
  - Mitigation: keep fields minimal, generated from existing activity/word-plan data, and explicitly marked as prototype conductor state.
- Risk: Browser-to-backend audio completion adds another event path.
  - Mitigation: make it narrow: session ID, activity ID, state revision, event type, audio sequence ID, result.
- Risk: Realtime may still speak generic phrases.
  - Mitigation: tool results should provide a concrete `learnerPrompt`, and diagnostics should show whether the prompt was available.
- Risk: Requiring 2-3 repeats slows testing.
  - Mitigation: keep it a v0 conductor setting, visible in debug, and easy to tune.
- Risk: Attempt evidence can look like scoring before Milestone 6.
  - Mitigation: label it prototype model evidence, not assessment, and avoid mastery language.

## Test Plan

- Type checks for shared schemas and tool arguments.
- Focused server checks for learner target generation and repeat-count transitions.
- Browser smoke checks for app-audio started/done/failed reporting.
- Manual Realtime scripts:
  - fresh session intro starts without learner speech
  - tutor names `m` as the concrete target
  - app audio plays without tutor overlap
  - tutor invites after app audio completion
  - loaded audio is not described as "still loading"
  - one correct repeat does not advance
  - two clear repeats advance
  - unclear or wrong attempt does not advance
  - diagnostics explain every transition

## Rollout

Implement phase by phase. Each phase should leave the app runnable and update affected current-state `*.spec.md` files when code changes land.

Do not continue to Milestone 6 scoring until this live-gap milestone either passes validation or records the remaining gaps explicitly.
