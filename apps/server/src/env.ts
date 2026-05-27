import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { config } from "dotenv";

for (const envPath of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../..", ".env")]) {
  if (existsSync(envPath)) {
    config({ path: envPath, override: false });
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required. Copy .env.example to .env and set ${name}.`);
  }

  return value;
}

function port(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return parsed;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  DATABASE_URL: required("DATABASE_URL"),
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_TTS_MODEL: process.env.OPENAI_TTS_MODEL ?? "gpt-4o-mini-tts",
  OPENAI_TTS_VOICE: process.env.OPENAI_TTS_VOICE ?? "marin",
  OPENAI_REALTIME_MODEL: process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-2",
  OPENAI_REALTIME_VOICE: process.env.OPENAI_REALTIME_VOICE ?? "marin",
  API_HOST: process.env.API_HOST ?? "127.0.0.1",
  API_PORT: port("API_PORT", 4000),
};
