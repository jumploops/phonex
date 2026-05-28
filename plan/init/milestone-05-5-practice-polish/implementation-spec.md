# Milestone 5.5 Implementation Spec: Practice Polish

Last updated: 2026-05-27

## Objective

Resolve the major Milestone 5 testing friction before adding scoring and word explorer behavior.

This milestone focuses on making the prototype feel coherent for a beginning reader:

- phonics audio should say the intended sounds, not letter names
- controls should be tap-first and visually understandable
- navigation should support forward and backward movement
- blending should use discrete steps instead of an imprecise continuous slider
- Realtime should tutor by modeling first, then asking the student to copy
- UI state should clearly show whether the coach is speaking, listening, waiting, or the app is playing audio

## Feedback Mapping

| Feedback | Primary Phase |
|----------|---------------|
| `c` sounds like letter name `see`; `ca` sounds like `cuh` instead of `cah` | [Phase 1](./phase-1-audio-pronunciation-contract.md) |
| Text buttons like `Listen`, `My turn`, and `Next` are confusing for a learner who cannot read yet | [Phase 2](./phase-2-child-legible-controls.md) |
| `Next` should be a right arrow; add a previous/back button | [Phase 3](./phase-3-activity-navigation.md) |
| Continuous blend slider does not work well; use discrete visible steps | [Phase 4](./phase-4-stepped-blending-and-tap-sounds.md) |
| Child should tap letters to hear context-dependent sounds | [Phase 4](./phase-4-stepped-blending-and-tap-sounds.md) |
| Realtime voice and button-triggered audio overlap or interrupt each other | [Phase 5](./phase-5-realtime-turn-state-and-audio-arbitration.md) |
| Realtime should guide the learner through what to do next | [Phase 5](./phase-5-realtime-turn-state-and-audio-arbitration.md) |
| UI should clearly show waiting/listening/speaking state | [Phase 5](./phase-5-realtime-turn-state-and-audio-arbitration.md) |
| A generated phoneme clip can be far too long, such as a stretched 14-second short-a sound | [Phase 7](./phase-7-audio-duration-guardrails.md) |

## End State

- Audio descriptors distinguish letter names from phonics sounds.
- Audio cache keys are versioned so old, incorrect clips are not reused.
- Main controls use icon-first buttons with accessible labels and adult-debug text only where appropriate.
- Previous and next are backend-owned activity navigation actions.
- Blend controls are discrete steps with visible markers.
- Tapping a grapheme plays the context-appropriate grapheme sound for the current word plan.
- Realtime can trigger an automated sound/animation sequence, such as highlighting `c`, playing /k/, then highlighting `ca`, playing the blend, then highlighting `cat`.
- Realtime, app audio, and learner turns share one visible turn state.
- Child-initiated app audio can interrupt or defer Realtime speech, and the coach can resume guidance afterward.
- Debug UI shows enough state to diagnose turn-loop issues without transcript storage.

## Non-Goals

- No Milestone 6 scoring.
- No mastery updates.
- No word explorer or generated word plans.
- No child-production readiness claims.
- No full curriculum or broad phonics rules beyond the v0 scope needed for current seed words.
- No human-recorded audio library.

## Phase Breakdown

1. [Audio Pronunciation Contract](./phase-1-audio-pronunciation-contract.md)
2. [Child-Legible Controls](./phase-2-child-legible-controls.md)
3. [Activity Navigation](./phase-3-activity-navigation.md)
4. [Stepped Blending And Tap Sounds](./phase-4-stepped-blending-and-tap-sounds.md)
5. [Realtime Turn State And Audio Arbitration](./phase-5-realtime-turn-state-and-audio-arbitration.md)
6. [Validation And Cleanup](./phase-6-validation-and-cleanup.md)
7. [Audio Duration Guardrails](./phase-7-audio-duration-guardrails.md)

## Larger Refactor Callouts

### Audio Sound Model

Current audio generation derives text directly from blend labels in a few places. That is too weak for phonics quality. We likely need an explicit sound rendering layer in `packages/phonics` that describes:

- the instructional label shown on screen
- the spoken/TTS input text
- pronunciation instructions
- whether the sound is a letter name, phoneme, blend, or word
- context notes such as short `a` versus long `a`

This should be backend-owned so the UI does not encode phonics rules.

Working decision: keep the pre-Milestone 7 sound model narrow. This phase only needs better prototype sounds for the current seed words. It can use explicit TTS cue text and instructions such as modeling `c` in `cat` as the /k/ sound and `ca` as the short-`a` blend, without implementing a full long-vowel or spelling-pattern engine yet.

### Activity Navigation

Current activity progression is mostly advance-only. Adding previous navigation should not mutate history in an ambiguous way before Milestone 6 attempt records exist. We need a small activity navigation service that makes the semantics explicit.

Working direction: navigation should be history-aware. If a previous activity record exists, going back should revisit that row so future attempt state, cached sounds, and debug history remain attached. If no row exists for the requested sequence position, the service can create the missing activity explicitly and mark that fallback in debug state.

### Practice Turn Controller

Realtime, cached TTS playback, mic listening, and learner prompts need one shared state machine. Without it, Milestone 6 scoring will inherit timing bugs. The likely refactor is a lightweight turn controller that owns states such as:

```text
idle
coach_speaking
app_audio_playing
waiting_for_tap
listening_for_attempt
processing
```

Working decisions:

- No explicit push-to-talk for v0.
- The turn-state machine should guide when the student is expected to listen, tap, or speak.
- The student can still tap letters/sounds while the tutor is talking; app audio should take local priority and the tutor should recover after the interaction.
- The guided flow should model first and ask the student to copy second, rather than relying on the student to act first.

## Cross-Cutting Risks

- Risk: fixing phonics audio by adding string hacks creates dead code when word explorer arrives.
  - Mitigation: put sound rendering in the phonics package and keep it tied to `WordPlan`.
- Risk: icons or imagery accidentally encourage picture guessing.
  - Mitigation: use universal action/navigation icons first, and avoid animal/object imagery tied to word meaning.
- Risk: previous navigation conflicts with future attempt history.
  - Mitigation: define whether back means "review previous sequence item" or "reactivate previous activity" before implementation.
- Risk: Realtime timing fixes become brittle prompt-only work.
  - Mitigation: add explicit turn-state patches and audio ownership rules instead of relying only on prompt wording.

## Decisions And Remaining Questions

- Use universal icons first for learner-facing controls.
- Keep the debug panel, and add a debug toggle for optional labels/extra data outside the panel.
- Prefer history-aware previous navigation that revisits a previous activity row when it exists.
- Keep context-dependent grapheme sounds simple before Milestone 7; focus on better TTS prompts/inputs for prototype seed words.
- Allow child-initiated tapping/audio to interrupt or defer Realtime speech; the tutor should resume guidance afterward.
- Do not add push-to-talk for v0; use the turn-state machine, while preserving a path for students who get stuck or ask questions.
- Implemented: the debug-label toggle shows optional action labels, target IDs, and extra on-surface state while the debug panel remains the detailed source of truth.
- Implemented: child-triggered cached app audio suppresses the remote Realtime audio element locally while the app sound or automated sequence is playing.
- Implemented: automated blend playback uses one `play_blend_sequence` tool and one `play_blend_sequence` UI patch, so the browser can highlight/play the sequence in order.
- Remaining: manually review regenerated TTS clips for the required seed-word sample set.
- Remaining: revisit previous-navigation reactivation semantics when Milestone 6 attempt rows exist.
- Implemented: generated MP3s are measured before cache insert, overlong clips are rejected/retried, accepted clips store `durationMs`, and the audio plan version was bumped.

## Acceptance Criteria

- Adult tester can complete a short guided practice loop without needing to read button text.
- `cat`-style phonics clips produce useful `/k/`, short-`a` blend, and word sounds.
- Previous/next navigation is deterministic and debug-visible.
- Blend steps are discrete and tappable.
- Tapping graphemes plays current-word sound assets or a clear fallback.
- Realtime can guide a model-then-copy flow and trigger automated sound/highlight sequences.
- Realtime state is visible, and child-triggered app audio has predictable priority over tutor speech.
- Bad generated clips are rejected before cache insert, and accepted clips persist measured duration.
- Remaining unanswered questions are documented before Milestone 6 starts.
