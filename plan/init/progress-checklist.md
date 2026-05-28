# Progress Checklist: Initial v0 Prototype

Last updated: 2026-05-27

Use this file as the execution tracker. Keep detailed implementation notes in the milestone and phase files.

## Milestone 1: Local App Shell

- [x] Phase 0: repo and tooling scaffold
- [x] Phase 1: local Postgres and schema baseline
- [x] Phase 2: web and server shell
- [x] Phase 3: developer workflow and docs
- [x] Milestone acceptance reviewed

## Milestone 2: Phonics Engine + Word Card

- [x] Phase 1: shared contracts and seed word plans
- [x] Phase 2: deterministic progression and activity model
- [x] Phase 3: word card, highlighting, and blend slider
- [x] Phase 4: debug dashboard baseline
- [x] Milestone acceptance reviewed

## Milestone 3: TTS Audio Cache

- [x] Phase 1: audio asset schema and local cache
- [x] Phase 2: TTS provider integration
- [x] Phase 3: prewarm API and slider playback
- [x] Phase 4: audio quality review
- [x] Milestone acceptance reviewed

## Milestone 4: Realtime WebRTC Tutor

- [x] Phase 1: browser Realtime client shell
- [x] Phase 2: Realtime call endpoint
- [x] Phase 3: tutor prompt and session config
- [x] Phase 4: connection observability
- [x] Milestone acceptance reviewed

## Milestone 5: Sideband Tools + UI Patches

- [x] Phase 1: sideband connection and dispatcher
- [x] Phase 2: UI patch SSE stream
- [x] Phase 3: activity tools
- [x] Phase 4: tool loop hardening
- [x] Milestone acceptance reviewed

## Milestone 5.5: Practice Polish

- [x] Phase 1: audio pronunciation contract
- [x] Phase 2: child-legible controls
- [x] Phase 3: activity navigation
- [x] Phase 4: stepped blending and tap sounds
- [x] Phase 5: Realtime turn state and audio arbitration
- [ ] Phase 6: validation and cleanup
- [x] Phase 7: audio duration guardrails
- [ ] Milestone acceptance reviewed

## Milestone: Realtime Guided Progression

- [x] Phase 0: provider contract and preflight
- [x] Phase 1: practice state snapshot and revision
- [x] Phase 2: current-state tools and stale guards
- [x] Phase 3: override handoff
- [x] Phase 4: prompt and tool schema rewrite
- [x] Phase 5: advance after success
- [ ] Phase 6: diagnostics, validation, and cleanup
- [ ] Milestone acceptance reviewed

## Milestone: Realtime Live Gaps

- [ ] Phase 0: baseline trace and contract check
- [x] Phase 1: learner-facing state contract
- [x] Phase 2: audio readiness and post-model handoff
- [ ] Phase 3: startup and prompt flow
- [x] Phase 4: attempt evidence and repeat policy
- [ ] Phase 5: conductor diagnostics and validation
- [ ] Milestone acceptance reviewed

## Milestone 6: Reading Attempt Scoring

- [ ] Phase 1: attempt persistence and manual scoring
- [ ] Phase 2: `score_attempt` tool
- [ ] Phase 3: skill state updates
- [ ] Phase 4: feedback and advancement loop
- [ ] Milestone acceptance reviewed

## Milestone 7: Word Explorer

- [ ] Phase 1: request capture and policy
- [ ] Phase 2: structured word-plan generation
- [ ] Phase 3: validation and big-word box
- [ ] Phase 4: end-to-end demo review
- [ ] Milestone acceptance reviewed

## Final v0 Review

- [ ] The full validation checklist passes.
- [ ] Known unknowns are captured in docs.
- [ ] AGENTS.md reflects actual setup, commands, and contracts.
- [ ] Specs exist for implemented source folders.
- [ ] No child-use claims are made.
