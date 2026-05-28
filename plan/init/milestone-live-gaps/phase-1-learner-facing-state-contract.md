# Phase 1: Learner-Facing State Contract

## Goal

Add deterministic learner-facing target fields so the tutor can name exactly what the learner should try.

## Scope

In scope:

- Extend the practice state snapshot with a small `learnerTarget`.
- Generate target fields from current seed word plans.
- Include target fields in tool result envelopes and sideband prompt state.
- Update diagnostics to show target display, prompt, repeat target, and completed repeats.

Out of scope:

- No generalized long-vowel or advanced word planning.
- No Milestone 6 scoring policy.
- No claim that the Realtime voice should synthesize phonics audio itself.

## Implementation Notes

Suggested conceptual fields:

```ts
learnerTarget: {
  kind: "phoneme" | "blend" | "word";
  display: "m";
  expectedAttemptCue: "mmm";
  learnerPrompt: "Try mmm.";
  repeatTarget: 2;
  completedRepeats: 0;
}
```

For v0:

- single-letter continuous sounds can use stretched cue text such as `mmm` or `sss`
- stop consonants should keep app audio authoritative and use neutral learner prompts such as `Try that sound.` rather than written `uh` cues
- short-a words can use existing seed phonics metadata
- full word attempts can use the display word

Keep these fields deterministic and boring. They are conductor hints, not a full phonics engine rewrite.

## Acceptance Criteria

- [ ] `get_current_activity` returns a learner-facing target.
- [ ] `model_current_activity` returns a learner-facing target.
- [ ] The Realtime prompt has access to the target without inferring from old conversation memory.
- [ ] Diagnostics show the target fields for copy/paste review.
- [ ] Tutor can say a concrete phrase like "Try mmm" for the first activity.

## Dependencies

- Existing word-plan and audio render-target helpers.
- Shared API schema updates.
