# Phase 2: Child-Legible Controls

## Goal

Make the primary controls understandable without reading words like `Listen`, `My turn`, and `Next`.

## Scope

In scope:

- replace primary text-heavy buttons with icon-first controls
- keep accessible labels for screen readers and adult testing
- move explanatory text into debug/tooltips where appropriate
- make controls large enough for tap-first use
- define disabled/loading states for guided Realtime mode

Out of scope:

- full design system
- production child accessibility audit
- decorative imagery tied to word meaning

## Decisions

- Start with universal action/navigation icons rather than emoji or custom illustrated buttons.
- Keep the debug panel.
- Add a debug toggle for optional labels and extra data outside the debug panel during adult prototype testing.

## Implementation Notes

Candidate control semantics:

```text
hear sound      -> speaker icon
my turn/speak   -> microphone icon
previous        -> left arrow
next            -> right arrow
replay/again    -> rotate/replay icon if needed
```

Icons should represent actions, not word clues. Avoid animal or object imagery that could encourage guessing from pictures.

If an icon library is introduced, keep it small and consistent. If not, use simple CSS/icon text only where it is robust.

The learner-facing default should be icon-first. Adult-visible labels can be enabled through the debug toggle, not shown as the primary child-facing UI.

## Acceptance Criteria

- [ ] Main controls can be understood by shape/icon without visible reading text.
- [ ] Buttons have stable sizes on mobile and desktop.
- [ ] Buttons have `aria-label` values for adult testing/accessibility.
- [ ] Realtime-guided disabled states are visually clear.
- [ ] Debug panel still exposes exact action names for adults.
- [ ] Debug toggle can show or hide optional labels/extra data outside the debug panel.

## Dependencies

- Milestone 5 UI patch stream and debug panel.

## Open Questions

- Should `My turn` become a visible microphone button only when the coach is waiting for speech?
- What exact extra data belongs behind the debug toggle versus inside the debug panel only?
