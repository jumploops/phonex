# Validation Checklist: Realtime Guided Progression

Last updated: 2026-05-27

## Environment

- [x] Local Postgres is running.
- [x] Migrations are applied.
- [ ] `OPENAI_API_KEY` is configured for Realtime.
- [x] `pnpm dev` starts server and web.
- [ ] Browser can start a Realtime voice session.

## Core Scripts

### Script 1: Guided Progression

1. Start a practice session.
2. Start Realtime voice.
3. Let tutor model `m`.
4. Say the expected sound.
5. Confirm tutor calls `advance_after_success`.
6. Confirm UI advances to `a`.
7. Confirm tutor models `a` without restarting Realtime.

Expected:

- same Realtime call remains active
- state revision increments
- tool result shows new current activity

### Script 2: Manual Override While Tutor Is Active

1. Start Realtime voice.
2. While tutor is speaking or preparing the next step, press right arrow.
3. Confirm UI moves to the next item.
4. Confirm tutor does not continue old sound guidance.

Expected:

- override handoff is logged
- current-state tool is called next
- old activity is not played

### Script 3: Stale Activity Guard

1. Capture an old completed activity ID.
2. Trigger or simulate a tool call that requests the old ID.
3. Confirm backend returns current state instead of publishing old UI/audio.

Expected:

- `staleRequest: true`
- current active word remains on screen
- no old `play_blend_sequence` patch is published

### Script 4: Exploration Does Not Derail

1. Let tutor model current activity.
2. Tap a grapheme or step.
3. Confirm app audio plays locally.
4. Confirm tutor returns to current activity.

Expected:

- local app audio priority remains intact
- state revision does not advance only because of exploration

## Engineering Checks

- [x] `pnpm typecheck` passes.
- [x] `pnpm build` passes.
- [x] New migration applies cleanly.
- [x] Tool schemas and prompt names match exactly.
- [x] Tool events capture requested/resolved state metadata.
- [x] UI diagnostics include state revision and stale request flag.
- [x] Browser smoke check loads the practice UI and verifies manual next/previous revision updates.

## Product Checks

- [ ] Tutor speaks in short turns.
- [ ] Tutor models before asking learner to copy.
- [ ] Tutor can advance without manual arrow after success.
- [ ] Manual arrows feel like overrides, not required progression.
- [ ] Tutor does not claim mastery or child-ready scoring.

## Revisit Log

- [ ] Decide whether `advance_after_success` survives after Milestone 6.
- [ ] Decide cancellation/suppression hardening after manual testing.
- [ ] Add compaction milestone once real session traces show useful history size.
