import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";

import { db, checkDatabase } from "../db/client.js";
import {
  activities,
  practiceSessions,
  profiles,
  type PracticeSessionRow,
  type ProfileRow,
} from "../db/schema.js";

export const DEV_PROFILE_ID = "profile_dev_adult";

export { checkDatabase };

export function serializeProfile(profile: ProfileRow) {
  return {
    id: profile.id,
    label: profile.label,
    createdAt: profile.createdAt.toISOString(),
  };
}

export function serializeSession(session: PracticeSessionRow) {
  return {
    id: session.id,
    profileId: session.profileId,
    status: session.status,
    mode: session.mode,
    realtimeCallId: session.realtimeCallId,
    stateRevision: session.stateRevision,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    summaryJson: session.summaryJson ?? null,
  };
}

export async function ensureDevProfile(label = "Adult Dev Tester"): Promise<ProfileRow> {
  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.id, DEV_PROFILE_ID),
  });

  if (existing) return existing;

  const [created] = await db
    .insert(profiles)
    .values({
      id: DEV_PROFILE_ID,
      label,
    })
    .returning();

  if (!created) {
    throw new Error("Failed to create dev profile.");
  }

  return created;
}

export async function createPracticeSession(input: {
  profileId?: string;
  mode?: string;
}): Promise<PracticeSessionRow> {
  const profile = input.profileId
    ? await db.query.profiles.findFirst({ where: eq(profiles.id, input.profileId) })
    : await ensureDevProfile();

  if (!profile) {
    throw new Error(`Profile not found: ${input.profileId}`);
  }

  const [session] = await db
    .insert(practiceSessions)
    .values({
      id: `sess_${randomUUID()}`,
      profileId: profile.id,
      status: "active",
      mode: input.mode ?? "guided_practice",
    })
    .returning();

  if (!session) {
    throw new Error("Failed to create practice session.");
  }

  return session;
}

export async function getPracticeSession(
  sessionId: string,
): Promise<PracticeSessionRow | undefined> {
  return db.query.practiceSessions.findFirst({
    where: eq(practiceSessions.id, sessionId),
  });
}

export async function updatePracticeSessionRealtimeCallId(input: {
  sessionId: string;
  realtimeCallId: string;
}): Promise<PracticeSessionRow> {
  const [session] = await db
    .update(practiceSessions)
    .set({
      realtimeCallId: input.realtimeCallId,
    })
    .where(eq(practiceSessions.id, input.sessionId))
    .returning();

  if (!session) {
    throw new Error(`Session not found: ${input.sessionId}`);
  }

  return session;
}

export async function incrementPracticeStateRevision(
  sessionId: string,
): Promise<PracticeSessionRow> {
  const [session] = await db
    .update(practiceSessions)
    .set({
      stateRevision: sql`${practiceSessions.stateRevision} + 1`,
    })
    .where(eq(practiceSessions.id, sessionId))
    .returning();

  if (!session) {
    throw new Error(`Session not found: ${sessionId}`);
  }

  return session;
}

export async function endPracticeSession(input: {
  reason?: string;
  sessionId: string;
}): Promise<PracticeSessionRow> {
  const [session] = await db
    .update(practiceSessions)
    .set({
      status: "ended",
      endedAt: new Date(),
      stateRevision: sql`${practiceSessions.stateRevision} + 1`,
      summaryJson: input.reason ? { reason: input.reason } : null,
    })
    .where(eq(practiceSessions.id, input.sessionId))
    .returning();

  if (!session) {
    throw new Error(`Session not found: ${input.sessionId}`);
  }

  return session;
}

export async function resetDevData(): Promise<void> {
  await db.delete(activities);
  await db.delete(practiceSessions);
  await db.delete(profiles);
}
