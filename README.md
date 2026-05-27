# Phonex

Phonex is an adult-tested local prototype for an AI-assisted early reading practice app.

## Quick Start

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create the local Postgres database:

   ```bash
   createdb phonex_dev
   ```

3. Configure the environment:

   ```bash
   cp .env.example .env
   ```

   `OPENAI_API_KEY` is required when generating new TTS audio cache files or
   starting Realtime voice. Existing cached clips can be served without it.

4. Run migrations:

   ```bash
   pnpm db:migrate
   ```

5. Start the app:

   ```bash
   pnpm dev
   ```

The web app runs on `http://localhost:5173` and proxies API calls to the Fastify server on `http://127.0.0.1:4000`.

Generated TTS audio is cached locally under `data/audio-cache/` and is not committed.

## Prototype Boundary

This v0 is for adult testing only. It is not ready for real child use, production deployment, or compliance review.
