# Phase 7: Continuous Agent And Conductor Actions

## Goal

Rework the live guided loop so the Realtime tutor stays continuously active, but app-audio actions are paced by the backend conductor instead of model-emitted mixed speech/tool responses.

The learner should experience Phonex as an always-present guide:

```text
tutor speaks -> brief gap -> app models sound -> brief gap -> tutor invites -> listens/waits
```

The agent should not be "turned off" between steps. It should have a valid no-op tool path for silence, background audio, and moments where it should simply wait.

## Context

Related docs:

- [`debug/realtime-mixed-response-tool-output-failure.md`](../../../debug/realtime-mixed-response-tool-output-failure.md)
- [`debug/realtime-advance-overlap-tool-errors.md`](../../../debug/realtime-advance-overlap-tool-errors.md)
- [`debug/realtime-startup-listening-state.md`](../../../debug/realtime-startup-listening-state.md)
- [`reference/openai-realtime-prompting.md`](../../../reference/openai-realtime-prompting.md)

Recent live testing shows two coupled problems:

- `model_current_activity` emitted in the same Realtime response as spoken tutor output keeps producing `invalid_tool_call_id`.
- After app audio plays, the tutor can stop progressing because the flow depends on a brittle model/tool turn rather than a deterministic conductor transition.

The Realtime guide also recommends a no-op wait tool for silence/background audio. That maps well to this product: the assistant should remain live and ready, but it needs a safe non-speaking action while the learner is quiet, app audio is playing, or speech is not addressed to the tutor.

## Scope

In scope:

- Add a Realtime no-op wait tool, likely named `wait_for_user`, for silence, background audio, side conversation, and non-addressed audio.
- Add prompt instructions for silence/background audio handling based on the Realtime guide.
- Stop relying on model-called `model_current_activity` for the primary guided flow.
- Make sideband response context support conductor-owned post-speech actions.
- Let the sideband directly dispatch/apply the backend modeling action after tutor speech has audibly stopped.
- Keep the Realtime session alive across activities; do not restart per activity.
- Preserve learner interruption: if the learner speaks or taps while tutor/app audio is active, the app can interrupt or recover through the conductor.
- Add diagnostics showing when the tutor is speaking, waiting, app audio is playing, and which conductor action is scheduled.

Out of scope:

- No production speech scoring.
- No Milestone 6 attempt persistence.
- No full removal of Realtime tools.
- No generalized child safety/compliance changes.
- No new activity sequencing policy beyond current v0 progression.

## Proposed Architecture

### 1. Split Speech From App Actions

The primary guided path should not ask the model to both speak and call `model_current_activity` in the same provider response.

Instead:

1. Sideband creates a speech-only response with exact learner-facing copy.
2. The response context records a planned conductor action:
   - `afterOutputAudioStopped: "model_current_activity"`
   - optionally `stateRevision`, expected activity ID, and reason.
3. Sideband waits for `output_audio_buffer.stopped` for that response.
4. Sideband waits the speech-to-app-audio gap.
5. Sideband directly runs the backend modeling action and publishes `show_activity` / `play_blend_sequence` patches.
6. Browser app audio reports completion.
7. Sideband waits the app-audio-to-coach gap.
8. Sideband creates a speech-only invite response: "Now it's your turn."
9. When invite audio stops, sideband publishes `listening_for_attempt`.

This makes Realtime responsible for spoken guidance and learner interpretation, while the backend conductor owns app actions and pacing.

### 2. Keep Realtime Continuously Live

Do not mute/disable the Realtime agent as the main way to pause the flow.

The target behavior:

- Realtime session remains connected.
- During app audio, remote tutor audio may still be locally muted/suppressed to avoid overlap.
- The tutor prompt says app audio is owned by the app and the tutor should stay quiet.
- The model has a no-op tool available when it hears silence or non-addressed audio.
- The conductor, not arbitrary model speech, decides when to move from waiting to modeling, inviting, listening, evaluating, and advancing.

### 3. Add `wait_for_user`

Tool contract:

```json
{
  "name": "wait_for_user",
  "description": "Call this when the latest audio does not need a spoken response, such as silence, background noise, app audio, side conversation, or speech not addressed to the tutor. This ends the turn without learner-facing speech.",
  "parameters": {
    "type": "object",
    "properties": {
      "reason": {
        "type": "string",
        "description": "Short diagnostic reason such as silence, background_audio, app_audio_playing, or not_addressed."
      }
    },
    "additionalProperties": false
  }
}
```

Prompt rules:

- If the latest audio is silence, background audio, app audio, side conversation, or not addressed to Phonex, call `wait_for_user`.
- Do not say "I'm here," "I didn't catch that," "Take your time," or "Let me know when you're ready."
- Use `wait_for_user` for non-addressed audio only.
- If the learner is clearly trying to answer but the sound is unclear, ask for one short clarification or submit uncertain attempt evidence according to the conductor state.

Implementation note: `wait_for_user` may replace or alias the current `wait_for_student` tool. Because this is still a prototype, prefer removing confusing old aliases once the new contract is live.

### 4. Reclassify Tools

Keep Realtime-callable tools for model interpretation and recovery:

- `get_current_activity`
- `advance_after_success`
- `record_attempt_note`
- `request_hint`
- `wait_for_user`
- `end_session`

Move app-audio-triggering actions out of the model-called primary path:

- `model_current_activity`
- `play_current_step`

These can remain internally callable backend actions, but the sideband conductor should trigger them directly in the guided happy path. If they remain exposed to Realtime for tester requests like "play that again," they must not be used in a mixed speech/tool response.

### 5. Conductor Response Context

Extend sideband response context with planned actions:

```ts
type ResponseContext = {
  reason: string;
  stateRevision?: number;
  doneTurnState?: PracticeTurnState;
  doneCue?: string;
  afterOutputAudioStopped?: {
    action: "model_current_activity" | "play_current_step" | "set_listening";
    stateRevision: number;
    activityId?: string;
    stepId?: string;
  };
};
```

The sideband should cancel planned actions when:

- the response is canceled or superseded,
- manual next/previous override occurs,
- the active activity or state revision no longer matches,
- the Realtime sideband connection is replaced.

### 6. Startup Target Flow

Target fresh-session flow:

1. Backend and browser readiness gates pass.
2. Sideband starts Realtime.
3. Sideband asks Realtime to call `get_current_activity` before speaking.
4. Tool result returns current target and startup copy.
5. Sideband creates a speech-only startup response:
   - "I'm Phonex, your reading buddy. Let's track your progress."
   - "Great, we're on the letter m, let's play the practice sound."
6. Response context schedules `model_current_activity` after audio stops.
7. Sideband publishes app audio patches after the speech-to-audio gap.
8. Browser plays/highlights the practice sound.
9. Browser reports app audio completion.
10. Sideband creates speech-only invite:
    - "Now it's your turn."
11. Invite completion moves UI to `listening_for_attempt`.
12. Learner speaks.
13. Realtime submits `advance_after_success` only after learner audio.

### 7. Advancement Target Flow

After enough clear repeats:

1. Realtime calls `advance_after_success` with structured evidence.
2. Backend advances state but does not immediately play next audio.
3. Sideband creates a speech-only transition:
   - "Nice try. Let's do the next one. Now we're going to practice the word mat."
4. Response context schedules next `model_current_activity`.
5. Sideband models next activity after output audio stops and the handoff gap.

## Diagnostics

Add or verify diagnostics for:

- response reason and response ID
- planned post-speech conductor action
- planned action scheduled/canceled/executed
- `wait_for_user` calls and reasons
- sideband outbound tool-output attempts and provider errors
- app-audio start/completion/failure
- current conductor phase and turn state
- whether Realtime is speaking, waiting, listening, or app audio is playing

The copied diagnostic payload should answer:

- Why is the tutor quiet right now?
- What action is scheduled next?
- Is the system waiting for tutor audio, app audio, or learner speech?
- Did a provider tool error stop a follow-up response?

## Acceptance Criteria

- [ ] The primary startup flow no longer relies on model-called `model_current_activity` in the same response as tutor speech.
- [ ] `invalid_tool_call_id` no longer appears during startup modeling.
- [ ] Tutor intro finishes before app audio starts.
- [ ] App audio finishes before tutor invite starts.
- [ ] Tutor says "Now it's your turn." after app audio completion.
- [ ] UI enters `listening_for_attempt` after the invite.
- [ ] Realtime remains connected continuously across modeling, waiting, attempts, and advancement.
- [ ] Silence/background/app audio leads to `wait_for_user`, not filler speech.
- [ ] Provider tool errors are visible in diagnostics and do not silently strand the conductor.
- [ ] Manual next/previous cancels stale planned conductor actions.

## Risks And Mitigations

- Risk: We create duplicate paths for modeling.
  - Mitigation: make the sideband-owned conductor path the primary guided path; leave model-callable playback only for explicit tester replay requests or remove it for v0.
- Risk: Realtime still combines speech and tools despite prompting.
  - Mitigation: avoid requiring model tool calls after speech for app actions; prompt becomes a backup, not the control plane.
- Risk: Planned conductor actions run after stale activity changes.
  - Mitigation: require stateRevision/activity ID checks before execution.
- Risk: `wait_for_user` hides unclear learner attempts.
  - Mitigation: prompt distinguishes non-addressed audio from clear learner attempts and unclear learner attempts.

## Open Questions

- Should `model_current_activity` and `play_current_step` be removed from the Realtime tool schema entirely for v0 guided mode?
- Should replay requests be handled by a separate conductor command instead of a Realtime tool?
- Should `wait_for_student` be deleted in favor of `wait_for_user`, or kept temporarily until all prompt references are removed?
- Does the sideband need direct tool-dispatch helpers that bypass tool event persistence, or should conductor-owned actions still persist as tool events with a synthetic provider call ID?
- Should the app cancel tutor speech if the learner speaks during the tutor's transition, or ignore early learner audio until `listening_for_attempt`?

## Dependencies

- Existing app-audio lifecycle reporting from Phase 2.
- Existing startup readiness gates from Phase 6.
- Existing learner target fields and repeat evidence.
- Current Realtime sideband response lifecycle and diagnostics.
- Debug analysis in `debug/realtime-mixed-response-tool-output-failure.md`.
