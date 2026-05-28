# Debug: Realtime Mixed Response Tool Output Failure

## Environment

- Date: 2026-05-27
- Runtime mode: local prototype with browser Realtime WebRTC call, server Realtime sideband, SSE UI patches, and backend-owned practice tools.
- Relevant files: `apps/server/src/services/sideband.ts`, `apps/server/src/services/realtimeTools.ts`, `packages/prompts/src/index.ts`, `apps/web/src/realtimeClient.ts`, `apps/web/src/App.tsx`.

## Repro / Observed

During fresh-session startup, the tutor speaks the intro and then tries to call `model_current_activity`.

The frontend Realtime log shows this ordering:

```text
response.output_item.done
  response_id=resp_DkJOFJU20pxaOUrOMrTZg
  item_type=message

response.function_call_arguments.done
  response_id=resp_DkJOFJU20pxaOUrOMrTZg
  call_id=call_0ayfe9cF7GaImBjm
  name=model_current_activity

conversation.item.done
  item_type=function_call
  item_name=model_current_activity

response.output_item.done
  response_id=resp_DkJOFJU20pxaOUrOMrTZg
  item_type=function_call
  item_name=model_current_activity

response.done
  response_id implied by preceding items

error
  invalid_request_error / invalid_tool_call_id
  Tool call ID 'call_0ayfe9cF7GaImBjm' not found in conversation.

output_audio_buffer.stopped
  response_id=resp_DkJOFJU20pxaOUrOMrTZg
```

The error still occurs after we changed the sideband to:

- send function outputs promptly from `response.function_call_arguments.done`,
- defer app-audio UI patches until `output_audio_buffer.stopped`,
- add speech/audio gaps.

## Expected

- The tutor should speak the intro.
- The practice sound should play after the intro audio has actually stopped.
- The provider should accept the tool result for `model_current_activity`.
- The tutor should continue after app audio completes and invite the learner attempt.

## What We Have Already Tried

1. **Dispatch from `response.function_call_arguments.done`.**
   - Result: `invalid_tool_call_id`.
   - Initial hypothesis: tool output was sent before the function-call item existed in conversation.

2. **Dispatch only from completed `response.done`.**
   - Result: audio overlap was reduced later, but `invalid_tool_call_id` still recurred in mixed spoken/tool responses.

3. **Delay function-call output until `output_audio_buffer.stopped`.**
   - Result: audio timing improved, but the provider still rejected the delayed `function_call_output`.

4. **Send function-call output promptly, but defer UI patches/audio playback.**
   - Result: the current logs still show `invalid_tool_call_id`.

These attempts suggest the issue is no longer just "which event boundary is late enough." The repeated failures point to a deeper mismatch in how we are answering this kind of tool call.

## Current Findings

- The failing response includes both a spoken `message` output item and a `function_call` output item.
- The failing tool is `model_current_activity`, which is usually called after the tutor says a learner-facing intro.
- Earlier `get_current_activity` calls appear to succeed more often because they are likely pure/silent tool-call responses before learner-facing speech.
- The browser receives the function-call events, but the sideband's `conversation.item.create` for `function_call_output` is rejected with `invalid_tool_call_id`.
- The error happens before `output_audio_buffer.stopped`, which confirms that output audio lifecycle and provider tool-call acceptance are related but not the same contract.
- Prompt instructions asking the model not to combine speech and tool calls are not a reliable enough control surface.

## Follow-Up: Tool-Only `wait_for_user` Still Fails

After moving primary app-audio actions to conductor-owned post-speech actions and removing `model_current_activity` from the exposed Realtime tool schema, the same provider error was observed for a tool-only no-op wait call:

```text
response.function_call_arguments.done
  response_id=resp_DkJeq8FF7TPREcVmdaRXv
  call_id=call_tmGlZqLUWHt16kCb
  name=wait_for_user

conversation.item.done
  item_type=function_call
  item_name=wait_for_user

response.output_item.done
  response_id=resp_DkJeq8FF7TPREcVmdaRXv
  item_type=function_call
  item_name=wait_for_user

response.done
  response_id=resp_DkJeq8FF7TPREcVmdaRXv

sideband
  Realtime response.done observed ... dispatching 1 function call(s)
  Tool wait_for_user succeeded.
  Realtime follow-up suppressed after wait_for_user.

provider error
  invalid_tool_call_id
  Tool call ID 'call_tmGlZqLUWHt16kCb' not found in conversation.
```

This weakens the "mixed spoken/tool response only" hypothesis. The likely issue is now either:

- the sideband is sending `function_call_output` on the wrong channel or at the wrong lifecycle boundary for this browser WebRTC call path,
- the sideband needs an additional event field or anchoring detail when creating `function_call_output`,
- the sideband and browser are seeing mirrored events, but only one side is accepted as the writer for tool outputs,
- or we are missing a race/correlation detail because diagnostics do not yet show outbound `conversation.item.create` payload metadata.

## Follow-Up: Mixed Spoken `advance_after_success` Strands The Flow

After adding richer diagnostics, a later trace showed the tutor saying it would check progress and continue, while also emitting `advance_after_success` in the same response:

```text
response.done tool-call summary
  response_id=resp_DkJvtDXZCwFziSCRRfVpy
  hasSpokenOutput=true
  output=[
    { type=message },
    {
      type=function_call,
      call_id=call_28NLJnZu5NFkgKoH,
      name=advance_after_success,
      arguments={"stateRevision":5,"expected":"at","heard":"at","confidenceLabel":"clear","matchedExpected":true,"repeatNumber":2}
    }
  ]

sideband
  Realtime skipped 1 function call(s) from mixed spoken/tool response ... to avoid invalid provider tool output.
```

The current guard prevents `invalid_tool_call_id`, but it also drops useful learner-attempt evidence. For `advance_after_success`, that strands the flow: the tutor has told the learner it will continue, but the backend never advances.

### Proposed Recovery

For mixed spoken/tool `advance_after_success` only:

1. Do not send `function_call_output` to the provider.
2. Keep the function-call arguments as backend evidence.
3. Schedule a post-speech conductor recovery action for the response ID.
4. After `output_audio_buffer.stopped`, dispatch `advance_after_success` internally with the original provider call ID for tool-event traceability.
5. If the backend advances, model the next activity through the conductor-owned app-audio path.
6. If the backend does not advance, set the UI back to `listening_for_attempt` with the backend retry cue.

This preserves the provider-error guard while keeping the app from getting stuck.

## Follow-Up: Stale Mixed Recovery Needs Learner Prompting

A later trace showed mixed recovery executing, but the recovered `advance_after_success` result returned `staleRequest=true`:

```text
mixed_recovery_dispatch_done
  toolName=advance_after_success
  resultStateRevision=16
  staleRequest=true
  nextExpectedAction=advance_after_success

sideband
  Mixed advance recovery returned to listening at revision 16.
```

The UI moved back toward listening, but the tutor did not say what to do next. For the learner, this is another stuck state.

### Proposed Refinement

- If a mixed `advance_after_success` recovery is stale but the submitted `expected` target still matches the current learner target, rebase the attempt onto the latest state revision and retry the backend-only advancement once.
- If the attempt remains stale or cannot be safely rebased, create a learner-facing retry response such as "Let's try that again. Try mat." and transition to listening only after that tutor audio stops.
- Normal non-advancing recovery should also speak the backend retry prompt instead of silently setting `listening_for_attempt`.

## Top Hypotheses

1. **Mixed speech + tool responses are the root trigger.**
   - The provider emits a response containing both a message and `model_current_activity`.
   - The sideband tries to answer the tool call while the provider still treats that call as part of an in-progress mixed response/audio lifecycle.
   - This would explain why changing from `arguments.done` to `response.done` to `output_audio_buffer.stopped` has not fully fixed the issue.

2. **The sideband cannot reliably answer tool calls generated in the browser WebRTC response path for this mixed response shape.**
   - The browser data channel sees the same events, but the sideband may not be the accepted writer for the matching `function_call_output` in this timing/path.
   - This needs verification against current OpenAI Realtime sideband function-calling docs.

3. **The event/payload contract is incomplete for current Realtime.**
   - We send:
     - `type: "conversation.item.create"`
     - `item.type: "function_call_output"`
     - `item.call_id`
     - `item.output`
   - The current API may require another field, ordering guarantee, or event path for mixed response outputs, such as anchoring to a prior item, using the same client channel, or waiting for a different item lifecycle event.

4. **We are still responding to the wrong logical call from the sideband's perspective.**
   - Less likely because the call ID in the error matches the visible frontend event.
   - Still possible if response/item IDs are mirrored differently between browser and sideband or if a stale sideband receives enough events to act despite connection replacement checks.

5. **The architectural shape is too model-driven for app-audio actions.**
   - The model is asked to decide when to call `model_current_activity`.
   - The product needs deterministic pacing: speak intro, wait for output stop, play app audio, wait for app audio completion, invite attempt.
   - For this flow, tool calls that trigger app audio may be better handled as sideband-owned conductor actions rather than Realtime provider function calls.

## Proposed Next Direction

Do not keep tuning event timing for `model_current_activity` in a mixed spoken/tool response. The safer architecture is to split speech and app actions deterministically:

1. The sideband creates a tutor response that speaks only the intro or transition.
2. That response context records a sideband-owned follow-up action, such as `afterOutputAudioStopped: model_current_activity`.
3. When `output_audio_buffer.stopped` arrives for that response, the sideband directly dispatches the backend modeling action without asking Realtime to call the tool.
4. The backend publishes `show_activity` / `play_blend_sequence` UI patches after the configured speech-to-audio gap.
5. After app audio completes, the sideband creates the next tutor response: "Now it's your turn."

This keeps Realtime responsible for speech and learner interpretation, while the backend conductor owns deterministic app-audio timing.

## Diagnostics To Add Before/With The Fix

- Log sideband outbound `conversation.item.create` attempts with:
  - response ID
  - item ID if available
  - call ID
  - tool name
  - event type that triggered dispatch
  - whether UI patches were deferred
- Log sideband provider errors separately from browser Realtime events so we know whether the same error arrives on both channels.
- Add a response context field for planned post-speech action and log when it is scheduled, canceled, or executed.
- Include the response output item summary from sideband events, not only browser diagnostics.
- Keep short sideband tool-call history keyed by provider call ID so an `invalid_tool_call_id` error can be correlated after the pending call has already been dispatched and removed.

## Open Questions

- Does current OpenAI Realtime sideband support sending `function_call_output` for tool calls emitted in a browser WebRTC response that also contains spoken message output?
- Is `conversation.item.create` still the correct sideband event for `function_call_output` in this call path, or should the browser data channel submit the tool output?
- Should `model_current_activity` and `play_current_step` stop being exposed as Realtime tools and become conductor-only sideband actions?
- Should Realtime tools be limited to interpretation/scoring actions like `advance_after_success`, where the model is responding to learner audio rather than triggering app audio?
