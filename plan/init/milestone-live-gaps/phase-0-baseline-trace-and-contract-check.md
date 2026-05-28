# Phase 0: Baseline Trace And Contract Check

## Goal

Capture the current broken live behavior in a copyable trace and verify the exact Realtime/client events needed for the fix.

## Scope

In scope:

- Run a fresh-session manual script before changing behavior.
- Capture diagnostics for startup, first model sequence, first learner attempt, and first advancement.
- Confirm which app-side event can safely report audio sequence completion to the backend.
- Confirm whether sideband `response.cancel`, `output_audio_buffer.clear`, and `response.create` behavior is sufficient for this milestone.

Out of scope:

- No product behavior changes.
- No prompt rewrite beyond documentation.
- No scoring or progression policy changes.

## Implementation Notes

- Use the existing diagnostics panel and copied JSON payload as baseline evidence.
- Record whether the model says "still loading" before or after tool calls.
- Record whether backend audio assets are present when the model claims loading.
- Record whether `model_current_activity` suppresses follow-up and whether a later learner utterance is what restarts the model.

## Acceptance Criteria

- [ ] Baseline trace documents startup without learner speech.
- [ ] Baseline trace documents app audio readiness versus Realtime "loading" speech.
- [ ] Baseline trace documents whether app-audio completion is invisible to the sideband.
- [ ] Provider/client event assumptions are written into the phase notes or follow-up debug doc.
- [ ] No code behavior changes are included in this phase.

## Dependencies

- Prior guided progression implementation.
- Existing diagnostic sidepanel and tool event persistence.
