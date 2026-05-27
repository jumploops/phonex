# Milestone 2 Implementation Spec: Phonics Engine + Word Card

Last updated: 2026-05-27

## Objective

Build the deterministic lesson core and the first child-facing practice surface without OpenAI.

The app should be able to select a simple activity, show a word as graphemes, highlight blend steps, and expose enough debug state to understand why the activity was chosen.

## End State

- Seed `WordPlan` objects exist for the first controlled word list.
- Shared Zod schemas and TypeScript types define word plans, activities, blend steps, and UI patches.
- Backend can select the next activity from a deterministic progression.
- Browser shows a word card and blend slider.
- Slider maps to discrete blend steps.
- Placeholder audio behavior exists so OpenAI is still not required.
- Debug dashboard shows current activity and progression state.

## Phase Breakdown

- [Phase 1: Shared Contracts and Seed Word Plans](./phase-1-shared-contracts-and-seed-word-plans.md)
- [Phase 2: Deterministic Progression and Activity Model](./phase-2-progression-and-activity-model.md)
- [Phase 3: Word Card and Blend Slider](./phase-3-word-card-and-blend-slider.md)
- [Phase 4: Debug Dashboard Baseline](./phase-4-debug-dashboard-baseline.md)

## Key Decisions

- Model words as graphemes from the beginning, even for single-letter v0 words.
- Hand-author seed word plans first. Do not use LLM-generated plans for the core sequence.
- Use discrete slider steps for v0, not continuous audio scrubbing.
- Keep the first progression deterministic until scoring evidence exists.
- Prefer simple API reads over complex client state.

## Seed Sequence

Start with:

```text
m
a
t
am
at
mat
sat
sam
tap
pat
cat
cap
map
```

Additional candidate short-a words can be added only when the initial sequence is stable:

```text
pan
fan
bat
hat
dad
```

## Acceptance Criteria

- Starting practice shows an activity without requiring OpenAI.
- The UI can show `mat` as `m a t`.
- The slider highlights `m`, then `m a`, then `m a t`.
- The backend can return the same activity after refresh.
- Debug state explains current activity, phase, word, required skills, and introduced skills.

## Revisit After This Milestone

- Confirm the first sequence is small enough for rapid testing.
- Confirm the `WordPlan` shape is sufficient before TTS assets depend on it.
- Decide whether letter-only activities and word activities share one activity type or separate types.
