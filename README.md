# Phonex

<p>
  <img src="./fonex_logo_transparent.png" alt="Phonex logo" width="160" />
</p>

Phonex is a local, adult-tested prototype for an AI-assisted early reading practice app. It pairs a simple phonics practice surface with cached sound clips, a deterministic progression engine, and an OpenAI Realtime tutor that guides the learner through sounds, blends, and early decodable words.

Demo video: [https://youtu.be/D20hkC9yHnM](https://youtu.be/D20hkC9yHnM)

## Prototype Status

The current app is usable for local adult testing through the pre-Milestone 6 guided-practice loop.

Implemented so far:

- Milestone 1: TypeScript monorepo, Fastify server, Vite React app, local Postgres, Drizzle migrations, and dev workflow.
- Milestone 2: deterministic seed phonics data, activity progression, word card, blend steps, and baseline debug visibility.
- Milestone 3: OpenAI TTS-backed audio generation, local MP3 cache, audio asset metadata, prewarm endpoint, playback, and duration guardrails.
- Milestone 4: browser WebRTC Realtime tutor setup with local diagnostics.
- Milestone 5: backend sideband connection, server-owned Realtime tools, SSE UI patches, and tool-event logging.
- Milestone 5.5 and follow-up live-gap work: icon-first learner controls, previous/next overrides, tap-to-hear sounds, stepped blending, tutor/app-audio arbitration, guided progression, repeat tracking, and richer conductor diagnostics.

Not complete yet:

- Milestone 6: persisted reading-attempt scoring, `score_attempt`, durable skill-state updates, and the final backend-owned feedback/advancement policy.
- Milestone 7: custom word explorer, structured word-plan generation, validation, redirects, and final v0 demo hardening.

The current advancement behavior is a prototype Realtime-guided heuristic. It is useful for testing the interaction loop, but it should not be treated as child pronunciation scoring or mastery assessment.

## Getting Started

### Prerequisites

- Node.js 22+
- pnpm 10+
- Local Postgres 17+
- OpenAI API key for Realtime voice and TTS cache misses

This project uses local Postgres directly. Docker is not the primary database path for v0.

### Install

```bash
pnpm install
```

### Create the local database

```bash
createdb phonex_dev
```

### Configure environment

```bash
cp .env.example .env
```

Update `.env` as needed:

```bash
DATABASE_URL=postgres://localhost/phonex_dev
API_HOST=127.0.0.1
API_PORT=4000
WEB_PORT=5173
OPENAI_API_KEY=...
```

Existing cached audio can be served without an OpenAI key, but new audio generation and Realtime voice require one.

### Run migrations

```bash
pnpm db:migrate
```

### Start the app

```bash
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

The Vite app proxies API calls to the Fastify server at `http://127.0.0.1:4000`.

## Useful Commands

```bash
pnpm dev          # start server and web app
pnpm db:migrate   # apply local Postgres migrations
pnpm typecheck    # typecheck all workspace packages
pnpm test         # run current workspace tests
pnpm build        # build all workspace packages
```

To reset local prototype data while the server is running:

```bash
curl -X POST http://127.0.0.1:4000/api/dev/reset
```

Generated TTS files live under `data/audio-cache/` and are ignored by git.

## Project Layout

```text
apps/
  server/      Fastify API, Postgres access, Realtime sideband, audio cache, conductor state
  web/         Vite React practice UI, WebRTC client, app-audio playback, diagnostics
packages/
  shared/      shared Zod schemas and TypeScript contracts
  phonics/     deterministic seed word plans and phonics helpers
  prompts/     Realtime prompt and provider-session config builders
drizzle/       SQL migrations for local Postgres
data/          local generated runtime data, including audio cache files
debug/         bug investigations and hypotheses
design/        design notes for non-trivial architecture changes
plan/          milestone and phase implementation specs
reference/     product spec, initial v0 plan, and OpenAI reference notes
```

## Documentation

- Product spec: [`reference/product-spec.md`](./reference/product-spec.md)
- Initial v0 plan: [`reference/init-v0-plan.md`](./reference/init-v0-plan.md)
- Initial implementation plan: [`plan/init/implementation-spec.md`](./plan/init/implementation-spec.md)
- Progress checklist: [`plan/init/progress-checklist.md`](./plan/init/progress-checklist.md)
- Root current-state spec: [`phonex.spec.md`](./phonex.spec.md)
- Contributor/agent workflow: [`AGENTS.md`](./AGENTS.md)

## Local Prototype Boundary

Phonex is not ready for real child use, production deployment, compliance review, or claims about reading mastery. The current system is a local adult-testing prototype meant to validate the guided phonics interaction before adding durable scoring, parent/child accounts, privacy controls, retention policy, and broader curriculum behavior.
