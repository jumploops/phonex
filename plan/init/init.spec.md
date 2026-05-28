# init

Initial v0 implementation plan for the Phonex prototype.

## Files

### `implementation-spec.md`
- Purpose: Overall v0 implementation spec and milestone breakdown.
- Key exports or entry points: Milestone links and cross-cutting acceptance criteria.
- Important dependencies: `reference/product-spec.md`, `reference/init-v0-plan.md`.

### `progress-checklist.md`
- Purpose: Execution checklist across initial v0 milestones.
- Key exports or entry points: Milestone and phase completion checkboxes.
- Important dependencies: Milestone docs in this folder.

### `validation-checklist.md`
- Purpose: End-to-end v0 validation checklist.
- Key exports or entry points: environment checks, product demo script, and engineering/product quality checks.
- Important dependencies: Milestone implementation.

## Subfolders

### `milestone-01-local-app-shell/`
- Purpose: Local app shell implementation plan.

### `milestone-02-phonics-engine-word-card/`
- Purpose: Phonics engine and word card implementation plan.

### `milestone-03-tts-audio-cache/`
- Purpose: TTS audio cache implementation plan.

### `milestone-04-realtime-webrtc-tutor/`
- Purpose: Realtime WebRTC tutor implementation plan.

### `milestone-05-sideband-tools-ui-patches/`
- Purpose: Sideband tools and UI patch implementation plan.

### `milestone-05-5-practice-polish/`
- Purpose: Practice polish plan for phonics audio quality, child-legible controls, navigation, stepped blending, tap sounds, and Realtime turn-state coherence.

### `milestone-realtime-guided-progression/`
- Purpose: Realtime guided progression redesign plan for current-state tools, stale-context guards, override handoff, and prototype advancement.

### `milestone-live-gaps/`
- Purpose: Realtime live-gap fix plan for clear startup, learner-facing targets, app-audio completion handoff, audio readiness, repeat policy, structured attempt evidence, and conductor diagnostics.

### `milestone-06-reading-attempt-scoring/`
- Purpose: Reading attempt scoring implementation plan.

### `milestone-07-word-explorer/`
- Purpose: Word explorer implementation plan.

## Dependencies / Contracts

- External dependencies: None.
- Internal dependencies: Reference docs and current-state specs.
- Important contracts: Unknowns should stay explicit and be revisited as milestones complete.

## TODOs / Technical Debt

- [ ] Mark progress as each milestone is completed.
