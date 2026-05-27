# Phase 3: Prewarm API and Slider Playback

## Goal

Connect word plans, audio assets, and the practice UI.

## Scope

In scope:

- `POST /api/audio-assets/prewarm`.
- Asset references on activity responses.
- Slider playback of step-specific audio.
- Listen control that plays a reasonable sequence for the current activity.
- Debug display of cache hits and misses.

Out of scope:

- Agent-controlled `play_phonics_asset` tool.
- Continuous scrubbing.
- Offline package of pregenerated assets.

## Implementation Notes

Prewarming can accept either:

```text
activityId
```

or:

```text
word
```

Prefer `activityId` for app behavior because it uses the exact snapshotted word plan.

Slider playback should be stepped:

```text
step changes -> play matching asset once
```

Throttle playback so dragging does not layer many overlapping clips.

## Acceptance Criteria

- Prewarming current `mat` activity creates assets for its blend steps.
- Activity API returns audio asset URLs for available steps.
- Slider plays the matching asset for each step.
- Repeated slider movement does not create new TTS calls.

## Dependencies

- Phase 2 TTS provider.

## Unknowns To Revisit

- Whether current and next activities should be prewarmed together to reduce waiting.
- Whether UI should show explicit audio-loading state for v0.
