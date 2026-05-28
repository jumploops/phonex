# debug

Bug investigation notes for reproductions, evidence, hypotheses, and proposed fixes before implementation changes.

## Files

### `milestone-04-realtime-next-audio.md`
- Purpose: Documents the Milestone 4 investigation for stale Realtime word context after `Next` and missing final `sat` playback.
- Key exports or entry points: Observed behavior, implementation evidence, top hypotheses, diagnostics, and proposed fix paths.
- Important dependencies: `apps/web/src/App.tsx`, `apps/web/src/realtimeClient.ts`, `apps/server/src/services/realtime.ts`, `apps/server/src/services/audio.ts`, `apps/server/src/services/activities.ts`, `packages/phonics/src/index.ts`, Milestone 5 sideband plans.

### `milestone-05-5-short-sound-listening.md`
- Purpose: Documents the Milestone 5.5 investigation for short phoneme attempts not reliably changing Realtime from waiting to listening.
- Key exports or entry points: Repro steps, current Realtime input path, practice turn-state mapping, top hypotheses, implemented diagnostic visibility, diagnostics, and potential fix paths.
- Important dependencies: `apps/web/src/App.tsx`, `apps/web/src/realtimeClient.ts`, `apps/server/src/services/realtime.ts`, `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `packages/prompts/src/index.ts`, `packages/shared/src/api.ts`.

### `milestone-05-5-realtime-stale-activity.md`
- Purpose: Documents the Milestone 5.5 investigation for the Realtime tutor staying on the prior activity after manual navigation or learner completion.
- Key exports or entry points: Repro steps, manual arrow override trace, tool activity resolution trace, top hypotheses, diagnostics, and proposed fix paths.
- Important dependencies: `apps/web/src/App.tsx`, `apps/server/src/server.ts`, `apps/server/src/services/activities.ts`, `apps/server/src/services/realtime.ts`, `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `packages/prompts/src/index.ts`, `packages/shared/src/api.ts`.

### `milestone-realtime-guided-progression-live-gaps.md`
- Purpose: Documents the live guided-progression investigation where startup is ambiguous, current-item prompting is generic, premature advancement is possible, and diagnostics do not expose the conductor decision path.
- Key exports or entry points: Repro steps, current architecture review, top hypotheses, proposed workflow fixes, diagnostics gaps, and validation script for the next fix.
- Important dependencies: `apps/server/src/services/realtime.ts`, `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `apps/server/src/services/practiceState.ts`, `apps/web/src/App.tsx`, `apps/web/src/realtimeClient.ts`, `packages/prompts/src/index.ts`, `packages/shared/src/api.ts`.

### `realtime-startup-listening-state.md`
- Purpose: Documents the investigation for Realtime starting before browser readiness, verbose/non-deterministic intro copy, and the visible turn state returning to `Waiting` instead of `Listening` after the tutor invites the learner attempt.
- Key exports or entry points: Repro steps, startup readiness review, prompt and app-audio handoff review, visible turn-state findings, top hypotheses, proposed fix direction, open questions, and validation script.
- Important dependencies: `apps/web/src/App.tsx`, `apps/web/src/realtimeClient.ts`, `apps/server/src/server.ts`, `apps/server/src/services/realtime.ts`, `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `apps/server/src/services/conductorState.ts`, `packages/prompts/src/index.ts`, `packages/shared/src/api.ts`.

### `realtime-invalid-tool-call-id.md`
- Purpose: Documents the investigation for Realtime `invalid_tool_call_id` errors when the sideband sends a `function_call_output` before the provider has finalized the function-call item in the conversation.
- Key exports or entry points: Observed provider error, event-order hypothesis, proposed buffering fix, and validation steps.
- Important dependencies: `apps/server/src/services/sideband.ts`, OpenAI Realtime function-call event ordering, tool event persistence, browser Realtime diagnostics.

### `realtime-prompt-log-not-visible.md`
- Purpose: Documents the investigation for missing Realtime prompt logs and tutor filler language despite prompt/session-update diagnostics being added.
- Key exports or entry points: Repro steps, prompt-log publishing path, browser diagnostic retention behavior, dev server/proxy findings, top hypotheses, proposed fixes, and manual checks.
- Important dependencies: `apps/server/src/services/sideband.ts`, `apps/server/src/services/sessionEvents.ts`, `apps/web/src/App.tsx`, `apps/web/vite.config.ts`, root `package.json`.

### `realtime-advance-overlap-tool-errors.md`
- Purpose: Documents the investigation for lingering Realtime tool errors and next-turn audio/UI progression overlapping the tutor's previous-turn summary.
- Key exports or entry points: Repro steps, tool-call dispatch review, advancement timing review, next modeling timing review, top hypotheses, proposed fixes, and open sequencing questions.
- Important dependencies: `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `apps/server/src/services/conductorState.ts`, `apps/server/src/services/practiceState.ts`, `apps/web/src/App.tsx`, `packages/prompts/src/index.ts`.

### `realtime-mixed-response-tool-output-failure.md`
- Purpose: Documents the investigation for persistent `invalid_tool_call_id` errors when Realtime emits tool calls that the server sideband answers with `function_call_output`.
- Key exports or entry points: Latest frontend event traces, already-tried dispatch boundaries, mixed-response and sideband-writer hypotheses, conductor-owned action proposal, diagnostics to add, and open Realtime sideband contract questions.
- Important dependencies: `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `packages/prompts/src/index.ts`, `apps/web/src/realtimeClient.ts`, `apps/web/src/App.tsx`.

### `short-a-tts-reads-cue.md`
- Purpose: Documents the investigation for short-a phoneme TTS clips reading the pronunciation cue text aloud instead of producing only the target sound.
- Key exports or entry points: Observed bad clip, expected short-a behavior, findings, hypothesis, proposed phonics-renderer fix, and validation steps.
- Important dependencies: `packages/phonics/src/index.ts`, `apps/server/src/services/audio.ts`, local audio cache metadata.

## Subfolders

None.

## Dependencies / Contracts

- External dependencies: None directly.
- Internal dependencies: Debug notes should link back to implementation files, specs, and milestone plans that explain the affected behavior.
- Important contracts: Debug docs capture current investigation state before code changes; they are not current-state implementation specs.

## TODOs / Technical Debt

- [ ] Add follow-up debug notes when copied Realtime event history or local mic activity instrumentation clarifies short-sound behavior.
- [ ] Add follow-up debug notes when tool argument/result metadata confirms whether stale activity IDs are driving old-word playback.
