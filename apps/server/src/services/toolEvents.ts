import { randomUUID } from "node:crypto";

import { desc, eq } from "drizzle-orm";

import { db } from "../db/client.js";
import { toolEvents, type ToolEventRow } from "../db/schema.js";

type ToolEventStatus = "started" | "succeeded" | "failed";

export function serializeToolEvent(event: ToolEventRow) {
  return {
    id: event.id,
    sessionId: event.sessionId,
    realtimeCallId: event.realtimeCallId,
    providerCallId: event.providerCallId,
    toolName: event.toolName,
    status: event.status as ToolEventStatus,
    argumentsJson: event.argumentsJson,
    resultJson: event.resultJson ?? null,
    errorMessage: event.errorMessage,
    createdAt: event.createdAt.toISOString(),
    completedAt: event.completedAt ? event.completedAt.toISOString() : null,
  };
}

export async function startToolEvent(input: {
  argumentsJson: unknown;
  providerCallId?: string | null;
  realtimeCallId?: string | null;
  sessionId: string;
  toolName: string;
}): Promise<ToolEventRow> {
  const [event] = await db
    .insert(toolEvents)
    .values({
      id: `tool_${randomUUID()}`,
      sessionId: input.sessionId,
      realtimeCallId: input.realtimeCallId ?? null,
      providerCallId: input.providerCallId ?? null,
      toolName: input.toolName,
      status: "started",
      argumentsJson: input.argumentsJson,
    })
    .returning();

  if (!event) {
    throw new Error("Failed to persist tool event.");
  }

  return event;
}

export async function completeToolEvent(input: {
  id: string;
  resultJson: unknown;
}): Promise<ToolEventRow> {
  const [event] = await db
    .update(toolEvents)
    .set({
      status: "succeeded",
      resultJson: input.resultJson,
      completedAt: new Date(),
    })
    .where(eq(toolEvents.id, input.id))
    .returning();

  if (!event) {
    throw new Error(`Tool event not found: ${input.id}`);
  }

  return event;
}

export async function failToolEvent(input: {
  errorMessage: string;
  id: string;
  resultJson?: unknown;
}): Promise<ToolEventRow> {
  const [event] = await db
    .update(toolEvents)
    .set({
      status: "failed",
      resultJson: input.resultJson ?? null,
      errorMessage: input.errorMessage,
      completedAt: new Date(),
    })
    .where(eq(toolEvents.id, input.id))
    .returning();

  if (!event) {
    throw new Error(`Tool event not found: ${input.id}`);
  }

  return event;
}

export async function listRecentToolEvents(
  sessionId: string,
  limit = 20,
): Promise<ToolEventRow[]> {
  return db.query.toolEvents.findMany({
    where: eq(toolEvents.sessionId, sessionId),
    orderBy: [desc(toolEvents.createdAt)],
    limit,
  });
}
