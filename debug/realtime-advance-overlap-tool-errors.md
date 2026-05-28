# Debug: Realtime Advance Overlap And Tool Errors

## Environment

- Date: 2026-05-27
- Runtime mode: local prototype with Vite web app, Fastify API server, browser Realtime WebRTC, server Realtime sideband, and SSE UI patches.
- Relevant files: `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `apps/server/src/services/conductorState.ts`, `apps/server/src/services/practiceState.ts`, `apps/web/src/App.tsx`, `packages/prompts/src/index.ts`.

## Repro / Observed

1. Start a Realtime guided practice session.
2. Complete an activity attempt well enough that the agent calls `advance_after_success`.
3. The app moves to the next turn while the agent is still summarizing or acknowledging the previous turn.
4. The app may start playing the next activity's modeled sounds before the agent says the learner-facing next-item intro, such as "now we're going to practice the word mat."
5. Tool errors still appear during the session.

### 2026-05-27 Follow-Up Evidence

Frontend Realtime logs showed this ordering during startup:

1. `response.output_item.done` for a spoken message.
2. `response.function_call_arguments.done` for `model_current_activity`.
3. `conversation.item.done` / `response.output_item.done` for the same function call.
4. `response.done` while the browser turn state was still `processing`.
5. App audio switched to `app_audio_playing` and an `invalid_tool_call_id` error appeared.
6. `output_audio_buffer.stopped` arrived about six seconds later for the same response.

This means `response.done` is not a safe proxy for "the tutor has finished speaking audibly." It only indicates generation is done; output audio can continue playing from the provider audio buffer afterward.

## Expected

- Tool outputs should only be sent for provider tool-call IDs that are still valid in the active conversation.
- After a successful attempt, the tutor should finish the previous-turn acknowledgement first.
- The tutor should introduce the new current item before triggering `model_current_activity`.
- App audio for the next turn should not begin until that new-item intro has finished.
- The UI should not look like it has advanced independently of the tutor's spoken pacing.

## Current Implementation Review

### Tool-Call Dispatch

- `sideband.ts` buffers `response.function_call_arguments.done`, `response.output_item.done`, and `conversation.item.done`.
- Actual dispatch is currently attempted from completed `response.done` output items.
- `trackResponseState` observes canceled responses and clears pending function calls for those responses.
- After `trackResponseState` returns, `handleSidebandMessage` still calls `extractFunctionCalls` for the same event.
- Because `trackResponseState` does not return a "skip dispatch" signal, a canceled `response.done` can still be inspected by `extractFunctionCalls`.
- That creates a plausible path where a tool call from a canceled or cleared response is dispatched anyway, and the sideband sends `function_call_output` for a call ID the provider no longer has in the conversation.

### Advancement Timing

- `advance_after_success` records prototype attempt evidence.
- When enough repeats are completed, it immediately calls `advanceToNextActivity`.
- It immediately builds and returns a `show_activity` UI patch for the new activity.
- `dispatchRealtimeTool` publishes all returned UI patches before the sideband creates the follow-up Realtime response.
- Therefore the browser can show the next activity before the tutor has finished speaking about the previous attempt.

### Next Modeling Timing

- `followupInstructionForTool("advance_after_success")` tells the model to briefly acknowledge the try, then immediately call `model_current_activity`.
- The follow-up text does not require a new-item intro before modeling.
- If the model follows the "immediately call" instruction aggressively, the next activity's `model_current_activity` tool can run before the spoken transition feels complete to the tester.
- `model_current_activity` publishes a `play_blend_sequence` patch with `createFollowupResponse: false`, so the app starts audio as soon as the tool executes and the browser receives the patch.

### Audio Buffer Timing

- Browser logs show `response.done` can arrive several seconds before `output_audio_buffer.stopped`.
- Dispatching `model_current_activity` on `response.done` can start local app audio while the tutor's generated speech is still playing.
- Because browser app audio mutes remote tutor audio, this sounds like the phoneme clip interrupts the tutor.
- The same early dispatch is a plausible contributor to `invalid_tool_call_id`, because the sideband sends `function_call_output` before the provider has fully completed the audible response lifecycle.

## Top Hypotheses

1. **Tool errors are still coming from canceled response dispatch.**
   - The previous buffering fix waits for `response.done`, but it does not stop extraction after `trackResponseState` decides that a response is canceled.
   - This matches recurring invalid tool-call ID errors after interruption, app-audio handoff, or manual override.

2. **The UI advances too early because `advance_after_success` publishes `show_activity` immediately.**
   - This is current behavior, not just a prompt issue.
   - It makes the next turn appear while the tutor is still completing the prior-turn spoken acknowledgement.

3. **The next app-audio model starts too early because the follow-up instruction compresses acknowledgement and modeling into one response.**
   - The model is told to acknowledge and then immediately call `model_current_activity`.
   - It is not required to say the new item intro before calling the tool.

4. **Provider-originated speech may still overlap sideband-created follow-ups.**
   - Browser data-channel events can mark provider responses as `provider_response`.
   - If those responses are not canceled or suppressed around app audio and sideband handoffs, they can create extra spoken summaries while backend progression continues.

## Proposed Fix

- Make `trackResponseState` return whether tool dispatch should be skipped for the current event, and skip `extractFunctionCalls` for canceled or non-completed `response.done` events.
- Tighten `advance_after_success` follow-up wording so successful advancement requires one spoken transition that includes the new item before `model_current_activity`.
- Stop using "immediately" where it encourages the model to chain next modeling before the spoken transition has clearly completed.
- Consider splitting advancement into a two-step pacing contract:
  - `advance_after_success` decides and records the new backend activity.
  - A follow-up response speaks the acknowledgement and new-item intro.
  - Only after that spoken response is done should the sideband or model trigger `model_current_activity`.
- If the immediate UI change remains confusing, defer the `show_activity` patch until the new-item intro is complete, or have `model_current_activity` own both `show_activity` and `play_blend_sequence` in a browser-safe sequence.
- Treat `output_audio_buffer.stopped`, not `response.done`, as the safe handoff point when a response includes both spoken output and a function call.
- Add a short deterministic gap after tutor audio before dispatching the function call that can trigger app audio.
- Add a short deterministic gap after app audio completion before creating the next tutor response.

## Implemented Patch

- `sideband.ts` now skips function-call extraction/dispatch for canceled or non-completed `response.done` events.
- Successful `advance_after_success` no longer emits the next activity `show_activity` patch immediately.
- The advancement follow-up now asks the tutor to say the acknowledgement and new-item transition before calling `model_current_activity`.
- `model_current_activity` now refreshes the visible activity and then emits the modeled audio sequence.
- The browser sequence player can play from the patch payload even when the matching activity state update has just been received and React has not committed it yet.
- Prompt instructions now explicitly avoid spoken status preambles during the structured lesson flow.

## Follow-Up Patch

- Function-call outputs are sent promptly from `response.function_call_arguments.done`, because delaying `function_call_output` until `output_audio_buffer.stopped` can make the provider reject the call ID.
- UI patches from app-audio-triggering tools are deferred instead of delaying the provider tool result.
- Deferred UI patches are published after `output_audio_buffer.stopped` plus a short handoff gap, so app audio does not begin at the exact moment tutor audio stops.
- App-audio completion handoff waits a short gap before asking the tutor to speak again.
- Prompt instructions now explicitly say not to include a tool call in the same spoken response when a backend follow-up says to speak before calling a tool.

## Open Questions

- Do we want the visual word card to change as soon as the backend advances, or only after the tutor has verbally introduced the next item?
- Should `model_current_activity` be callable by the model after a spoken intro, or should the sideband deterministically trigger it after a tagged response completes?
- Should app audio always cancel any active provider response before starting playback, or only mute remote audio locally?
- Are the current tool errors all `invalid_tool_call_id`, or are there additional tool failure modes in the copied diagnostics?
