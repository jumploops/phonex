# Implementation Spec: Initial v0 Prototype

Last updated: 2026-05-27

## Context

- Product source: [`reference/product-spec.md`](../../reference/product-spec.md)
- Initial scope source: [`reference/init-v0-plan.md`](../../reference/init-v0-plan.md)
- Repository operating guide: [`AGENTS.md`](../../AGENTS.md)

This plan turns the initial v0 scope into an executable milestone plan for a local, adult-tested prototype of the reading practice app.

The product bet for v0 is:

> The app feels like a live reading buddy, but the agent can only operate through deterministic phonics, progression, scoring, and UI tools owned by the backend.

## Objective

Build a local prototype where an adult tester can:

1. Start a browser-based reading practice session.
2. See a simple word or sound card.
3. Use a blend slider that highlights graphemes and plays cached phonics audio.
4. Speak a reading attempt.
5. Receive short realtime coach feedback.
6. Advance through a deterministic early phonics progression.
7. Ask for a custom word and receive a bounded teach-now, redirect, or save-for-later response.
8. Review session events, attempts, tool calls, skill state, generated word plans, and audio cache behavior in a debug dashboard.

## Non-Goals

- No real child testing.
- No child account, parent account, payment, or auth system.
- No raw audio storage by default.
- No App Store, mobile client, or production deployment work.
- No third-party analytics.
- No full curriculum.
- No open-ended chatbot.
- No perfect pronunciation scoring.
- No human-recorded audio library.

## Stack Decision

Use a TypeScript monorepo:

```text
apps/
  web/                  # Vite + React + TypeScript
  server/               # Fastify + TypeScript
packages/
  shared/               # Zod schemas and shared types
  phonics/              # deterministic phonics engine
  prompts/              # Realtime and structured-output prompts
drizzle/
  schema and migrations
data/
  audio-cache/          # generated TTS files, gitignored
```

Recommended tools:

- Package manager: `pnpm`
- Frontend: Vite, React, TypeScript
- Backend: Fastify, TypeScript
- Database: local Postgres, not Docker-managed Postgres
- ORM/migrations: Drizzle
- Validation: Zod
- Realtime voice: OpenAI Realtime over WebRTC
- TTS: OpenAI TTS
- Structured word plans: OpenAI structured-output model call

The exact OpenAI model names, Realtime event names, and session payload shapes must be verified against current OpenAI docs during the relevant milestone. They are deliberately isolated behind provider modules so later updates do not leak into product logic.

## Core Architecture

```text
Browser web app
  - practice screen
  - word card
  - blend slider
  - mic controls
  - local cached audio playback
  - WebRTC connection to Realtime
  - SSE stream for backend UI patches
  - debug dashboard

Fastify backend
  - local API
  - Realtime call setup
  - sideband control connection
  - tool dispatcher
  - phonics engine
  - progression engine
  - scoring policy
  - structured word-plan generation
  - TTS generation and cache metadata
  - Postgres persistence

Local Postgres
  - profiles
  - practice_sessions
  - words
  - activities
  - attempts
  - skill_states
  - audio_assets
  - tool_events
  - requested_words
```

## Boundary Contracts

The backend owns:

- current activity
- word difficulty
- word-plan validity
- skill state
- progression
- attempt scoring policy
- hint policy
- UI patch state
- audio cache records
- all persisted session history

The Realtime coach owns:

- voice delivery
- warmth and pacing
- short spoken feedback
- turn-taking
- deciding when to call tools

The coach must not independently choose lesson content, decide custom-word suitability, score progress, or mutate UI state without a backend tool result.

## Local Postgres Policy

v0 uses a developer-managed local Postgres instance. Do not add Docker Compose as the required database path.

Baseline assumptions:

- Postgres is installed locally through the developer's preferred system package manager or app.
- The app connects through `DATABASE_URL`.
- The default local database name can be `phonex_dev`.
- Setup docs should include direct commands for creating the database.
- Migrations are run from the server or repo root through Drizzle scripts.

If contributors later want Docker as an optional convenience, that should be documented separately and must not replace local Postgres as the main path.

## Data Model Baseline

Start with these tables:

- `profiles`: adult test profiles only.
- `practice_sessions`: session lifecycle and Realtime call metadata.
- `words`: seed and generated word plans.
- `activities`: current and historical learning activities.
- `attempts`: adult tester attempts, heard text, confidence, outcome, and hint level.
- `skill_states`: simple mastery counters by profile and skill.
- `audio_assets`: generated audio cache metadata.
- `tool_events`: Realtime tool calls and backend results.
- `requested_words`: requested words, decisions, validation state, and suggested alternatives.

Use JSONB for full `word_plan_json`, tool arguments/results, and session summaries where strict relational columns would slow iteration.

## Milestone Breakdown

1. [`milestone-01-local-app-shell`](./milestone-01-local-app-shell/implementation-spec.md): create the monorepo, local Postgres persistence, basic server, web shell, and dev workflow.
2. [`milestone-02-phonics-engine-word-card`](./milestone-02-phonics-engine-word-card/implementation-spec.md): add seed word plans, progression, activity contracts, word card, slider, and debug visibility without OpenAI.
3. [`milestone-03-tts-audio-cache`](./milestone-03-tts-audio-cache/implementation-spec.md): add TTS generation, local file cache, audio asset API, and playback from the slider.
4. [`milestone-04-realtime-webrtc-tutor`](./milestone-04-realtime-webrtc-tutor/implementation-spec.md): add browser WebRTC setup and a minimal Realtime tutor without backend tools.
5. [`milestone-05-sideband-tools-ui-patches`](./milestone-05-sideband-tools-ui-patches/implementation-spec.md): add sideband server control, server-owned tools, and deterministic UI patches.
5.5. [`milestone-05-5-practice-polish`](./milestone-05-5-practice-polish/implementation-spec.md): polish phonics audio quality, tap-first controls, previous/next navigation, stepped blending, and Realtime turn-state coherence before scoring.
5.6. [`milestone-realtime-guided-progression`](./milestone-realtime-guided-progression/implementation-spec.md): keep one Realtime session alive while backend current-state tools own progression, stale guards, overrides, and prototype advancement.
5.7. [`milestone-live-gaps`](./milestone-live-gaps/implementation-spec.md): fix live guided-progression gaps around startup, learner-facing targets, app-audio completion, audio readiness, repeat policy, structured attempt evidence, and conductor diagnostics.
6. [`milestone-06-reading-attempt-scoring`](./milestone-06-reading-attempt-scoring/implementation-spec.md): add attempt scoring, hint policy, skill updates, feedback, and advancement.
7. [`milestone-07-word-explorer`](./milestone-07-word-explorer/implementation-spec.md): add custom word requests, structured generation, validation, redirects, and final demo hardening.

## Revisit Points

Some details should stay intentionally provisional until earlier milestones produce evidence:

- TTS phoneme quality should be reviewed after Milestone 3 before relying on isolated stop consonant clips.
- Practice-control and Realtime turn-state polish should happen before Milestone 6 so scoring does not depend on confusing or overlapping interaction states.
- Live guided progression should be stabilized before Milestone 6 so scoring does not mask startup, audio handoff, or premature-advance issues.
- Realtime model names, event names, and sideband payload shapes should be verified at Milestones 4 and 5.
- Scoring strictness should be tuned after Milestone 6 with adult test transcripts.
- Custom word validation rules should be narrowed after Milestone 7 exposes common request patterns.
- AGENTS.md should be filled in after Milestone 1 establishes actual commands, folders, and contracts.

## Cross-Cutting Acceptance Criteria

- `pnpm dev` starts the local web and server apps.
- The app uses local Postgres through `DATABASE_URL`.
- The browser can create a session and load a current activity.
- The slider can demonstrate `m -> ma -> mat` with highlighting and audio.
- Realtime voice can greet, listen, and respond.
- Backend tools select activities, score attempts, and push UI patches.
- The debug dashboard makes decisions inspectable.
- The v0 demo script in [`validation-checklist.md`](./validation-checklist.md) passes for an adult tester.

## Documentation Requirements

As code is added, update:

- `AGENTS.md` once real commands and paths exist.
- Folder-level `*.spec.md` files for source folders.
- Any API, schema, environment, or setup docs created during implementation.
- This plan when a later milestone is intentionally revised based on earlier findings.
