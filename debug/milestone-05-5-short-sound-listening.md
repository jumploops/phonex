# Debug: Milestone 5.5 Short Sound Realtime Listening

## Environment

- Date: 2026-05-27
- Runtime mode: local adult prototype with Milestone 5.5 practice polish changes in progress
- Relevant services/dependencies:
  - Browser Realtime WebRTC client in `apps/web/src/realtimeClient.ts`
  - Practice turn-state UI in `apps/web/src/App.tsx`
  - Realtime session config and prompt tools in `packages/prompts/src/index.ts`
  - Server-side Realtime call creation in `apps/server/src/services/realtime.ts`
  - Server-side Realtime sideband and tool dispatcher in `apps/server/src/services/sideband.ts` and `apps/server/src/services/realtimeTools.ts`
  - OpenAI Realtime for microphone input, voice output, VAD, tool calls, and response timing

## Repro Steps

1. Start the local app and practice session.
2. Start Realtime voice.
3. Let the tutor model a simple activity such as `m`.
4. When the UI/tutor asks for the learner turn, produce a short `m` sound.
5. Repeat with a stretched `mmmm` sound.
6. Navigate to the next simple sound, such as from `m` to `a`.
7. Observe whether the tutor updates from the old sound to the new active sound.

## Observed

- A stretched sound causes the visible turn state to change from `Waiting` to `Listening`.
- A short sound such as a brief `m` often leaves the UI in `Waiting`.
- This makes it look like the Realtime agent is not hearing the learner unless the sound is sustained.
- After navigating to the next sound, the screen can show the new sound while the Realtime tutor still behaves as if the previous sound is current.

## Expected

- When the tutor asks the learner to produce a phoneme, the UI should clearly show that the app is ready for input.
- A development tester should be able to tell whether:
  - the app expects input but no voice activity has been detected
  - local microphone energy was detected
  - the Realtime provider emitted a speech-start event
  - the Realtime tutor understood enough to respond
- For short phonics sounds, especially stop consonants and brief nasal sounds, the system should not depend only on a long conversational speech segment.
- When manual navigation changes the active activity, the tutor should either receive a clear current-activity refresh or be forced to re-query backend state before continuing.

## Current Implementation State

### Realtime Input Path

- `startRealtimeSession` requests browser microphone access with `navigator.mediaDevices.getUserMedia({ audio: true })`.
- The local audio track is added directly to the browser `RTCPeerConnection`.
- The browser does not currently inspect microphone levels, segment audio, buffer attempts, or detect local voice activity before sending audio to Realtime.
- The Realtime client forwards only data-channel event summaries to React:
  - event timestamp
  - event type string
- The Realtime client does not expose event payloads, audio levels, transcript deltas, VAD confidence, or input buffer durations.

### Realtime Provider Config

- `buildRealtimeSessionConfig` configures:

```ts
audio: {
  input: {
    turn_detection: {
      type: "semantic_vad",
    },
  },
  output: {
    voice: input.voice,
  },
}
```

- There are no current VAD tuning parameters in the local config.
- The prompt tells the tutor to model first with `play_blend_sequence`, then ask the student to copy.
- The prompt does not change input detection behavior; it can only guide tutor speech and tool use.

### Browser Turn-State Logic

The shared turn states are:

```text
idle
coach_speaking
app_audio_playing
waiting_for_tap
listening_for_attempt
processing
```

`App.tsx` changes turn state from several sources:

- Activity load and `show_activity` patches set `waiting_for_tap`.
- `play_audio_and_highlight` and `play_blend_sequence` eventually set `listening_for_attempt` after app audio finishes.
- The manual `My turn` control sets `listening_for_attempt`.
- Realtime data-channel event types are mapped by `practiceTurnStateFromRealtimeEvent`:
  - event type containing `input_audio_buffer.speech_started` -> `listening_for_attempt`
  - event type containing `input_audio_buffer.speech_stopped` -> `processing`
  - `response.done` or `response.output_item.done` -> `waiting_for_tap`
  - output-audio delta events -> `coach_speaking`

Important implication: when the UI changes from `Waiting` to `Listening` because of a spoken sound, that is currently a proxy for a Realtime event, not proof that the browser microphone locally detected the sound.

### App Audio Arbitration

- Cached app audio owns local playback while phonics clips are playing.
- While app audio plays, the browser mutes the remote tutor audio element with `setRemoteAudioMuted(true)`.
- This does not mute the local microphone track.
- `setMuted` only changes local microphone track `enabled`, and is controlled by the adult voice mute button.

### Server Sideband

- The server-side Realtime sideband processes tool calls and publishes UI patches.
- It does not receive local microphone levels or low-level VAD timing.
- It currently reacts to function-call events, not to every input-audio event.

### Debug Visibility

The debug panel currently shows:

- voice connection state
- Realtime call ID/model/voice
- Realtime event count
- last Realtime event type
- visible turn state and source

It does not show:

- recent event history
- event timestamps relative to learner prompt
- local microphone level
- whether the browser saw acoustic energy
- whether Realtime received a short input buffer but discarded it
- whether the tutor generated an internal interpretation without a visible tool or response
- whether the tutor received a current-activity update after manual previous/next navigation
- which activity, word, step, UI patch, and tool events were current when the tutor gave stale guidance

## Top Hypotheses

### 1. Provider VAD is not firing for very short phoneme attempts

This is the strongest current hypothesis.

The visible `Listening` transition after a stretched sound likely comes from `input_audio_buffer.speech_started`. If short `m` does not produce that event, the UI stays in `Waiting` even if a human in the room can hear the sound.

Possible causes:

- the sound is below VAD duration threshold
- the sound is below energy threshold
- semantic VAD is optimized for conversational speech turns rather than isolated phoneme production
- a short nasal /m/ has lower high-frequency energy than speech-like syllables or words

### 2. The UI state name is misleading for the current state machine

`Waiting` currently means "no provider speech-start event is active" or "the last mapped event was response completion." It does not necessarily mean "the app is not ready for the learner."

After a tutor prompt, the app may be expecting learner input, but if the provider has not emitted `speech_started`, the visible state can remain `Waiting`. That makes a VAD issue look like a tutoring-state issue.

### 3. We are not logging enough Realtime event history to distinguish missed input from unmapped events

The app only records the last event type and a count. A short sound may produce events that are not mapped by `practiceTurnStateFromRealtimeEvent`, or events may fire too quickly to understand from the final state.

Examples to check:

- input buffer commit events without `speech_started`
- transcription or response events that indicate the provider heard something
- quick `speech_started` followed by `speech_stopped` where final visible state becomes `Processing` or `Waiting`
- server-side sideband events that are not mirrored into browser debug state

### 4. Browser capture processing may suppress or smooth short phonics sounds

The current `getUserMedia` call uses browser defaults. The browser or OS may apply echo cancellation, noise suppression, and automatic gain control. These are useful for meetings but may reduce short, isolated, low-energy phoneme attempts.

This is especially plausible for a short /m/ if it is quiet, low-pitched, or not close to the microphone.

### 5. Realtime prompt flow asks for phoneme imitation, but input detection is still speech-turn based

The tutor can ask the learner to copy a sound, but the provider turn detector is still trying to decide when a user speech turn starts and ends. Isolated phoneme work may need an app-owned capture window or a local voice-activity layer, not only a conversational Realtime turn detector.

### 6. App audio or tutor audio timing may still mask the beginning of the attempt

Milestone 5.5 mutes remote tutor audio during cached app playback, but there can still be tight timing between:

- the end of app audio
- the tutor asking for the learner turn
- the learner starting immediately
- Realtime turn detection becoming ready

If the learner starts too early, the first short sound may fall into a transition period. Stretching the sound would make the later portion visible to VAD, which matches the observed behavior.

### 7. Manual navigation updates the screen faster than the tutor's conversational context

Manual `Next`/`Previous` changes the backend activity and publishes a `show_activity` UI patch. The server also sends a sideband `session.update` when a sideband connection exists.

However, a session instruction update may not be enough to override the model's active conversational context if it was already talking about the previous sound or preparing a follow-up. The tutor may continue from the old `m` context even though the screen and backend now show `a`.

### 8. The tutor may need an explicit post-navigation refresh/cancel path

The current UI patch stream is browser-facing. It does not itself create a Realtime conversation item that says "the activity changed to `a`; stop the old prompt and refresh." The sideband `session.update` changes instructions/tools, but it does not necessarily interrupt an active response or require a fresh `show_activity`/`get_next_activity` tool call.

This could explain why the tutor remains stuck on the previous sound after manual navigation even though the backend state is correct.

## Diagnostics Before Fixing

Run these before changing code:

1. Use debug labels and the debug panel during the repro.
2. Record the `Turn state`, `Turn state source`, `Realtime events`, and `last Realtime event type` after:
   - a short `m`
   - a stretched `mmmm`
   - a full word such as `mat`
   - a louder short `m`
3. Confirm whether `voiceMuted` is off and the Realtime voice status is `Connected`.
4. Confirm no app audio is still playing when the learner begins the attempt.
5. Test a few sound classes:
   - continuous: `mmmm`, `ssss`
   - vowel: short `a`
   - stop: `t`, `p`, `c` /k/
   - full word: `mat`
6. Check whether any short sounds increment `Realtime events` without changing the final turn state.
7. Check whether the tutor responds to short sounds even when the UI never shows `Listening`.
8. After manual next/previous navigation, capture:
   - current activity ID and word
   - active step label
   - latest `show_activity` UI patch
   - latest Realtime event types
   - latest tool events
   - whether the tutor speaks the old or new sound

## Proposed Investigation Instrumentation

These are diagnostic changes to consider before behavior changes:

- Add a bounded recent Realtime event log instead of only last event type.
- Include event timestamps and source state transitions.
- Add a simple local microphone level meter for adult debugging only.
- Add a local "mic energy seen" debug flag that is separate from provider `speech_started`.
- Add a diagnostic sidepanel with a copyable JSON payload that includes activity, active step, turn state, mic activity, recent Realtime events, recent UI patches, recent tool events, and audio target metadata.
- Add a debug marker for app-owned learner-turn windows:
  - `waiting_for_attempt`: app expects the learner to speak
  - `speech_detected`: provider or local meter sees voice activity
  - `processing`: provider is handling the attempt

## Implemented Diagnostic Visibility

- `apps/web/src/realtimeClient.ts` now emits compact Realtime event summaries with timestamps, event type, selected primitive IDs, error metadata, and text/transcript/delta lengths.
- `apps/web/src/realtimeClient.ts` now samples local microphone energy with Web Audio and reports bounded `rms`, `peak`, and `detected` values. It does not store raw audio.
- `apps/web/src/App.tsx` now keeps bounded logs for:
  - Realtime provider events
  - local mic activity
  - practice turn-state transitions
  - UI patches
  - recent sideband tool events
- `apps/web/src/App.tsx` now shows a Realtime diagnostics sidepanel with the current activity, active step, turn state, local mic signal, latest provider/tool/UI-patch status, recent event history, and a copyable JSON payload. If browser clipboard access fails, the payload textarea is selected for manual copy.

Use the payload to compare:

- local mic `detected: true` with no provider `input_audio_buffer.speech_started`
- provider events that occur without a final turn-state change
- manual next/previous `show_activity` patches with stale Realtime guidance that still references the previous word or step

## Potential Fix Paths

### Path A: Rename/split the turn states

Separate app expectation from provider detection:

```text
waiting_for_attempt
speech_detected
processing
```

This would make the UI honest: after the tutor asks the learner to copy, the app can show that it is ready even before provider VAD fires. A short missed sound would then appear as "ready but no speech detected" rather than "not listening."

### Path B: Tune Realtime VAD/input settings

Investigate whether current Realtime input settings support lower thresholds, prefix padding, shorter silence windows, or a different turn-detection mode that is better for brief phonics attempts.

Before implementing this path, verify against the current official OpenAI Realtime docs because provider configuration names and supported values can change.

### Path C: Add local microphone activity detection for UI feedback

Use the browser's local audio track to drive a lightweight debug/UX signal independent of Realtime provider VAD. This would not score the attempt and should not store raw audio.

This is likely useful even if provider VAD is tuned, because it tells us whether the browser/OS captured the short sound at all.

### Path D: Add an app-owned attempt capture window

After model-then-copy playback, explicitly enter a short attempt window. The UI could show `Listening` during that window and let Realtime/provider events refine the state.

This keeps the no-push-to-talk decision while avoiding a fully passive "wait forever for VAD" model.

### Path E: Adjust tutoring for sound class

For continuous phonemes such as /m/ and /s/, the tutor can ask for a stretched sound during early practice. For stop consonants, this is not pedagogically appropriate, so we still need technical support for brief attempts.

### Path F: Add an explicit activity-change Realtime handoff

After manual next/previous navigation, send a Realtime-side instruction or response event that tells the tutor the active activity changed and asks it to refresh via backend tools before continuing. If an old response is active, consider canceling or suppressing it before the new guidance starts.

## Current Assessment

The primary issue is probably not that the microphone is disconnected. The strongest read is that our visible state is tied to provider VAD events, and provider VAD is not reliably treating very short phoneme attempts as speech turns.

The next safe step is diagnostic visibility: log recent Realtime event sequences, add a local mic activity signal, and capture active activity/step/tool/UI-patch history in one copyable payload. After that, decide whether to tune provider turn detection, split app-ready versus provider-detected states, add a bounded app-owned attempt window for Milestone 6 scoring, or add a stronger Realtime handoff on manual navigation.
