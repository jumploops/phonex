# Phase 3: Word Card and Blend Slider

## Goal

Build the first usable practice screen: a word card, large controls, grapheme highlighting, and a stepped blend slider.

## Scope

In scope:

- Practice screen layout.
- Word card component.
- Grapheme highlighting.
- Blend slider component.
- Listen, My Turn, and Next controls as local UI actions.
- Placeholder sound behavior before TTS exists.

Out of scope:

- Realtime microphone flow.
- Generated audio.
- Advanced animation.
- Parent dashboard.

## Implementation Notes

Keep the screen focused:

- one word or sound
- one obvious next action
- large controls
- collapsible debug panel

The slider should map position to `blendSteps`:

```text
0.00-0.33 -> first step
0.34-0.66 -> second step
0.67-1.00 -> final step
```

For placeholder audio, a simple beep, silent state change, or text-only debug marker is enough. Do not block this milestone on phoneme audio quality.

## Acceptance Criteria

- `mat` renders as separate graphemes.
- Moving the slider changes highlighted graphemes.
- The UI does not shift or resize as highlights change.
- Next advances to the next deterministic activity.
- The app remains usable with no OpenAI key.

## Dependencies

- Phase 2 activity API.

## Unknowns To Revisit

- Final visual style after the product has real audio and voice.
- Whether the slider should be touch-first custom UI or native range input for v0.
