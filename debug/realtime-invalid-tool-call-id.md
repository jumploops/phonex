# Debug: Realtime Invalid Tool Call ID

## Environment

- Date: 2026-05-27
- Runtime mode: local prototype with browser Realtime WebRTC call and server sideband tool dispatcher.
- Relevant services/dependencies: OpenAI Realtime sideband, `apps/server/src/services/sideband.ts`, Realtime function-call events, tool result output injection.

## Repro / Observed

During first-letter modeling, the Realtime event stream reported:

```text
invalid_request_error / invalid_tool_call_id
Tool call ID 'call_...' not found in conversation.
```

The browser context at the time was the first `m` activity while app audio was playing.

The issue recurred after the first buffering fix on the `a` activity while app audio was playing:

```text
invalid_request_error / invalid_tool_call_id
Tool call ID 'call_...' not found in conversation.
```

## Expected

When Realtime calls a backend tool, the sideband should:

1. wait until the provider has committed/finalized the function-call item in the conversation,
2. dispatch the backend tool once,
3. send `conversation.item.create` with a matching `function_call_output.call_id`,
4. optionally create a follow-up response.

## Findings

- The sideband was dispatching tools as soon as it saw `response.function_call_arguments.done`.
- That event gives complete arguments, but in this live trace the provider rejected the subsequent `function_call_output` because the tool call ID was not yet found in the conversation.
- The sideband already also listened for `response.output_item.done` and `conversation.item.done`, which are better confirmation points that the function-call item exists.
- After the first fix, the sideband stopped dispatching from `response.function_call_arguments.done` but still dispatched from `response.output_item.done` / `conversation.item.done`.
- OpenAI's Realtime function-calling guide shows `response.done` as the event whose `response.output[]` contains the completed function-call item and `call_id` used for the later `function_call_output`.
- The Realtime event reference notes that `response.function_call_arguments.done` can also be emitted when a response is interrupted, incomplete, or cancelled, so argument completion alone is not a safe execution trigger.

## Hypothesis

The sideband is still answering the function call too early. For this Realtime sideband call path, `response.output_item.done` / `conversation.item.done` is not a reliable enough confirmation that `conversation.item.create` can attach a `function_call_output`. `response.done` with `status: "completed"` is the safer boundary because the completed response output includes the function-call item.

## Proposed Fix

- Buffer function-call arguments on `response.function_call_arguments.done`.
- Do not dispatch the backend tool from that event.
- Treat `response.output_item.done` and `conversation.item.done` only as diagnostic/buffering events.
- Dispatch only from `response.done` when `response.status === "completed"` and `response.output[]` includes `function_call` items.
- Merge buffered arguments into the finalized item if the item omits arguments.
- Clear buffered calls on response cancellation.

## Validation

- Re-run fresh-session voice startup.
- Confirm no `invalid_tool_call_id` provider errors appear.
- Confirm `get_current_activity` and `model_current_activity` tool events still appear once each.
- Confirm app audio still plays and the post-invite turn-state patch still moves to `listening_for_attempt`.
