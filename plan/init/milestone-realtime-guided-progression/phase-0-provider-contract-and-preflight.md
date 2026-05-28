# Phase 0: Provider Contract And Preflight

## Goal

Verify the Realtime event contract needed for override handoff and response cancellation before changing tool behavior.

## Scope

In scope:

- review current OpenAI Realtime docs for response cancellation/suppression events
- identify sideband event names used for function-call output, response creation, and cancellation
- confirm whether `session.update` can update instructions/tools mid-call without losing the current WebRTC session
- document exact event payloads before implementation
- choose whether Phase 3 cancels active responses, suppresses remote audio locally, or both

Out of scope:

- implementing cancellation
- prompt rewrite
- tool replacement

## Implementation Notes

The local reference says dynamic conversation flow via `session.update` is an appropriate pattern, but it does not define the exact cancellation event contract. Before code changes, verify the current official provider docs or local provider reference for:

- response cancellation event type
- whether cancellation applies to active sideband responses
- whether cancel events are safe if no response is active
- whether function-call output must be followed by `response.create`
- how to inject a user/system-style handoff item into the Realtime conversation

Record the selected payloads in this phase doc or a follow-up debug/design note before Phase 3 implementation.

## Findings

Verified against the current OpenAI Realtime API reference on 2026-05-27:

- `session.update` is the event used to update session instructions/tools during an active Realtime session.
- `conversation.item.create` with `item.type = "function_call_output"` is the event used to return backend tool output for a model function call.
- `response.create` is the event used to continue model inference after a function-call output when a follow-up model response is desired.
- `response.cancel` is the event used to cancel an in-progress response. It accepts optional `response_id`; if omitted, it cancels the in-progress response in the default conversation.
- The provider documentation says `response.cancel` is safe if no response is active; the provider returns an error while leaving the session unaffected.
- For WebRTC/SIP calls, `output_audio_buffer.clear` cuts off current output audio and should be preceded by `response.cancel`.

Selected override payloads:

```json
{ "type": "response.cancel" }
```

```json
{ "type": "output_audio_buffer.clear" }
```

```json
{
  "type": "session.update",
  "session": {
    "type": "realtime",
    "instructions": "<rebuilt authoritative-state prompt>",
    "tools": ["<current-state tool schemas>"],
    "tool_choice": "auto"
  }
}
```

```json
{
  "type": "response.create",
  "response": {
    "output_modalities": ["audio"],
    "input": [
      {
        "type": "message",
        "role": "user",
        "content": [{ "type": "input_text", "text": "<override handoff>" }]
      }
    ]
  }
}
```

Fallback behavior:

- If there is no sideband connection, the server still updates backend state and browser UI; the next tool call or future sideband reconnect will receive the current snapshot.
- If cancellation reports no active response, keep the handoff and current-state session update because the provider says the session remains unaffected.
- Browser local app audio still mutes remote tutor audio during cached audio playback, so cancellation is not the only audio arbitration mechanism.

## Acceptance Criteria

- [x] Exact Realtime event names and payload shapes are documented for cancellation/suppression.
- [x] We know whether override handoff can safely cancel an active response.
- [x] We know the fallback if cancellation is unsupported or unreliable.
- [x] Phase 3 has enough provider-event detail to implement without guessing.

## Dependencies

- Local Realtime prompting reference.
- Current OpenAI Realtime API docs or saved current provider references.

## Open Questions

- Does cancellation stop already-buffered audio, or do we still need local remote-audio suppression?
- Should override handoff be a conversation item, a `response.create` input, or both?
