# Phase 4: Prompt And Tool Schema Rewrite

## Goal

Rewrite the Realtime tutor prompt and tool schemas around authoritative backend state, explicit conversation flow, and current-state tools.

## Scope

In scope:

- prompt structure based on local Realtime prompting guidance
- concise conversation flow with exit criteria
- current-state priority rules
- stale request recovery instructions
- manual override rules
- tool descriptions aligned exactly with registered tools
- no-op wait behavior for silence/background audio

Out of scope:

- response cancellation mechanics
- scoring implementation
- word explorer behavior

## Implementation Notes

Recommended prompt sections:

```text
# Role and Objective
# Speaking Style
# Authoritative State
# Conversation Flow
# Tools
# Override Handling
# Attempt and Completion Policy
# Unclear Audio and Silence
# Boundaries
```

Core prompt requirements:

- backend current state is authoritative
- previous activities are background only
- do not reuse activity IDs from older tool results
- use current-state tools for product actions
- after modeling, ask for exactly one learner attempt
- after a clear successful attempt, call `advance_after_success`
- if a tool returns `staleRequest: true`, stop old guidance and continue with returned current state
- keep spoken turns short

Tool schema descriptions should include "Use when" and "Do not use when" guidance where helpful. Avoid broad "always" rules unless they are necessary.

## Acceptance Criteria

- [x] Prompt mentions only tools that are actually registered.
- [x] `get_next_activity` is removed from prompt and tool list.
- [x] Prompt has explicit Sync, Model, Invite Attempt, Feedback, and Advance flow.
- [x] Prompt defines override recovery and stale request behavior.
- [x] Prompt defines brief no-op/silence behavior through `wait_for_student`.
- [ ] Representative manual transcripts show shorter and less stale tutor behavior.

## Dependencies

- Phase 2 tool names and result envelope.
- Phase 3 override handoff shape.

## Open Questions

- How much sample phrasing should be included before it becomes repetitive?
- Should `wait_for_student` return a UI patch or only a tool event?
