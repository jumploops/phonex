# Phase 3: Startup And Prompt Flow

## Goal

Make a fresh Realtime session start predictably with a short tutor intro, current-state sync, app modeling, and a clear learner invite.

## Scope

In scope:

- Rewrite startup instructions so "loading" filler is not acceptable.
- Keep backend sync first, but define what the tutor says once state is available.
- Use learner-facing target fields in the spoken invite.
- Ensure first-turn behavior does not depend on the learner speaking.
- Keep manual override behavior compatible with the new flow.

Out of scope:

- No open-ended greeting conversation.
- No new persona or long coaching script.
- No new Realtime session per activity.

## Implementation Notes

Target startup flow:

1. Sideband sends current state and start response.
2. Tutor calls `get_current_activity`.
3. Tutor gives one short intro or acknowledgement after state is available.
4. Tutor calls `model_current_activity`.
5. Browser plays app audio and reports completion.
6. Sideband creates post-model invite response.
7. Tutor asks for the concrete target once.

The tutor should not say:

- "still loading the activity"
- "try the current item"
- "I am waiting for the audio tool"

The tutor may say:

- "I'm Phonex, your reading buddy. Let's track your progress."
- "Great, we're on the letter m, let's play the practice sound."
- "Your turn. Try mmm."

Keep exact wording tunable in the prompt and tool result `spokenPrompt`/`learnerPrompt`.

## Acceptance Criteria

- [ ] Starting voice produces a coherent first tutor line without learner speech.
- [ ] The first activity is modeled before the learner is asked to copy.
- [ ] The invite names the target.
- [ ] Loading/tool implementation language is not spoken.
- [ ] Manual previous/next override still refreshes current state and models the new activity.

## Dependencies

- Phase 1 learner-facing target fields.
- Phase 2 post-model audio completion handoff.
- Prompt and tool schema updates.
