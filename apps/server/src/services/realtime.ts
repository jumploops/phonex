import { createHash } from "node:crypto";

import { buildRealtimeSessionConfig } from "@phonex/prompts";
import { RealtimeCallResponseSchema, type RealtimeCallResponse } from "@phonex/shared/api";
import { WordPlanSchema } from "@phonex/shared/phonics";

import { env } from "../env.js";
import { getOrCreateCurrentActivity } from "./activities.js";
import {
  DEV_PROFILE_ID,
  getPracticeSession,
  updatePracticeSessionRealtimeCallId,
} from "./practice.js";
import { startRealtimeSideband } from "./sideband.js";

export class RealtimeInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RealtimeInputError";
  }
}

export class RealtimeProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RealtimeProviderError";
  }
}

export async function createRealtimeCall(input: {
  sessionId: string;
  sdpOffer: string;
}): Promise<RealtimeCallResponse> {
  const session = await getPracticeSession(input.sessionId);
  if (!session) {
    throw new RealtimeInputError(`Session not found: ${input.sessionId}`);
  }

  if (session.profileId !== DEV_PROFILE_ID) {
    throw new RealtimeInputError("Realtime is only available for the local adult dev profile.");
  }

  if (!input.sdpOffer.trim().startsWith("v=")) {
    throw new RealtimeInputError("Expected an SDP offer.");
  }

  if (!env.OPENAI_API_KEY) {
    throw new RealtimeProviderError("OPENAI_API_KEY is required to start Realtime voice.");
  }

  const activityBundle = await getOrCreateCurrentActivity(session.id);
  const wordPlan = WordPlanSchema.parse(activityBundle.activity.wordPlanJson);
  const sessionConfig = buildRealtimeSessionConfig({
    profileLabel: DEV_PROFILE_ID,
    currentActivityLabel: wordPlan.displayWord,
    model: env.OPENAI_REALTIME_MODEL,
    voice: env.OPENAI_REALTIME_VOICE,
  });
  const formData = new FormData();
  formData.set("sdp", input.sdpOffer);
  formData.set("session", JSON.stringify(sessionConfig));

  const response = await fetch("https://api.openai.com/v1/realtime/calls", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      "OpenAI-Safety-Identifier": safetyIdentifierForProfile(session.profileId),
    },
    body: formData,
  });

  const sdpAnswer = await response.text();
  if (!response.ok) {
    throw new RealtimeProviderError(
      `OpenAI Realtime call failed with ${response.status}: ${sdpAnswer.slice(0, 500)}`,
    );
  }

  const callId = callIdFromLocation(response.headers.get("Location"));
  if (callId) {
    await updatePracticeSessionRealtimeCallId({
      sessionId: session.id,
      realtimeCallId: callId,
    });
    startRealtimeSideband({
      callId,
      currentActivityLabel: wordPlan.displayWord,
      sessionId: session.id,
    });
  }

  return RealtimeCallResponseSchema.parse({
    sessionId: session.id,
    callId,
    sdp: sdpAnswer,
    model: env.OPENAI_REALTIME_MODEL,
    voice: env.OPENAI_REALTIME_VOICE,
    createdAt: new Date().toISOString(),
  });
}

function safetyIdentifierForProfile(profileId: string): string {
  return createHash("sha256").update(`phonex:${profileId}`).digest("hex");
}

function callIdFromLocation(location: string | null): string | null {
  if (!location) return null;

  const parts = location.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? null;
}
