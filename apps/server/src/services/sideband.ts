import { createHash } from "node:crypto";

import WebSocket from "ws";

import {
  buildRealtimeTutorInstructions,
  buildRealtimeToolSchemas,
} from "@phonex/prompts";

import { env } from "../env.js";
import { DEV_PROFILE_ID } from "./practice.js";
import { dispatchRealtimeTool } from "./realtimeTools.js";
import { sessionEventHub } from "./sessionEvents.js";

type SidebandConnection = {
  callId: string;
  processedCallIds: Set<string>;
  sessionId: string;
  socket: WebSocket;
};

type FunctionCallEvent = {
  argumentsText: string;
  providerCallId: string;
  toolName: string;
};

const sidebandsBySession = new Map<string, SidebandConnection>();

export function startRealtimeSideband(input: {
  callId: string;
  currentActivityLabel?: string;
  sessionId: string;
}): void {
  if (!env.OPENAI_API_KEY) return;

  sidebandsBySession.get(input.sessionId)?.socket.close();

  const url = `wss://api.openai.com/v1/realtime?call_id=${encodeURIComponent(input.callId)}`;
  const socket = new WebSocket(url, {
    headers: {
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      "OpenAI-Safety-Identifier": safetyIdentifierForSession(input.sessionId),
    },
  });
  const connection: SidebandConnection = {
    callId: input.callId,
    processedCallIds: new Set<string>(),
    sessionId: input.sessionId,
    socket,
  };

  sidebandsBySession.set(input.sessionId, connection);

  socket.on("open", () => {
    publishSidebandDebug(input.sessionId, "Realtime sideband connected.");
    sendSessionUpdate(connection, input.currentActivityLabel);
    sendStartResponse(connection);
  });

  socket.on("message", (data) => {
    void handleSidebandMessage(connection, data.toString()).catch((error: unknown) => {
      publishSidebandDebug(
        input.sessionId,
        error instanceof Error ? error.message : "Realtime sideband event failed.",
        "error",
      );
    });
  });

  socket.on("close", () => {
    if (sidebandsBySession.get(input.sessionId) === connection) {
      sidebandsBySession.delete(input.sessionId);
    }
    publishSidebandDebug(input.sessionId, "Realtime sideband closed.", "warning");
  });

  socket.on("error", (error) => {
    publishSidebandDebug(input.sessionId, `Realtime sideband error: ${error.message}`, "error");
  });
}

function safetyIdentifierForSession(sessionId: string): string {
  return createHash("sha256").update(`phonex:${sessionId}`).digest("hex");
}

export function updateRealtimeActivityContext(input: {
  activityLabel: string;
  sessionId: string;
}): void {
  const connection = sidebandsBySession.get(input.sessionId);
  if (!connection || connection.socket.readyState !== WebSocket.OPEN) return;

  sendSessionUpdate(connection, input.activityLabel);
}

function sendSessionUpdate(
  connection: SidebandConnection,
  currentActivityLabel?: string,
): void {
  const promptInput: { currentActivityLabel?: string; profileLabel: string } = {
    profileLabel: DEV_PROFILE_ID,
  };
  if (currentActivityLabel) {
    promptInput.currentActivityLabel = currentActivityLabel;
  }

  connection.socket.send(
    JSON.stringify({
      type: "session.update",
      session: {
        type: "realtime",
        instructions: buildRealtimeTutorInstructions(promptInput),
        tools: buildRealtimeToolSchemas(),
        tool_choice: "auto",
      },
    }),
  );
}

function sendStartResponse(connection: SidebandConnection): void {
  sendResponseCreate(
    connection,
    "Start the practice session now by calling get_next_activity with reason session_start. Do not speak before the tool result is available.",
  );
}

function sendResponseCreate(connection: SidebandConnection, text?: string): void {
  connection.socket.send(
    JSON.stringify({
      type: "response.create",
      response: {
        output_modalities: ["audio"],
        ...(text
          ? {
              input: [
                {
                  type: "message",
                  role: "user",
                  content: [
                    {
                      type: "input_text",
                      text,
                    },
                  ],
                },
              ],
            }
          : {}),
      },
    }),
  );
}

async function handleSidebandMessage(
  connection: SidebandConnection,
  message: string,
): Promise<void> {
  const event = parseRealtimeEvent(message);
  const functionCall = extractFunctionCall(event);

  if (!functionCall) return;
  if (connection.processedCallIds.has(functionCall.providerCallId)) return;
  connection.processedCallIds.add(functionCall.providerCallId);

  const result = await dispatchRealtimeTool({
    argumentsText: functionCall.argumentsText,
    providerCallId: functionCall.providerCallId,
    realtimeCallId: connection.callId,
    sessionId: connection.sessionId,
    toolName: functionCall.toolName,
  });

  connection.socket.send(
    JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: functionCall.providerCallId,
        output: JSON.stringify(result),
      },
    }),
  );
  sendResponseCreate(connection);
}

function parseRealtimeEvent(message: string): Record<string, unknown> {
  const parsed = JSON.parse(message) as unknown;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Realtime sideband event was not an object.");
  }

  return parsed as Record<string, unknown>;
}

function extractFunctionCall(event: Record<string, unknown>): FunctionCallEvent | null {
  if (event.type === "response.function_call_arguments.done") {
    const providerCallId = stringField(event, "call_id");
    const toolName = stringField(event, "name");
    const argumentsText = stringField(event, "arguments") ?? "{}";

    if (providerCallId && toolName) {
      return { providerCallId, toolName, argumentsText };
    }
  }

  if (event.type === "response.output_item.done" || event.type === "conversation.item.done") {
    const item = event.item;
    if (!item || typeof item !== "object") return null;

    const itemRecord = item as Record<string, unknown>;
    if (itemRecord.type !== "function_call") return null;

    const providerCallId = stringField(itemRecord, "call_id");
    const toolName = stringField(itemRecord, "name");
    const argumentsText = stringField(itemRecord, "arguments") ?? "{}";

    if (providerCallId && toolName) {
      return { providerCallId, toolName, argumentsText };
    }
  }

  return null;
}

function stringField(record: Record<string, unknown>, field: string): string | null {
  const value = record[field];
  return typeof value === "string" ? value : null;
}

function publishSidebandDebug(
  sessionId: string,
  message: string,
  severity: "info" | "warning" | "error" = "info",
): void {
  sessionEventHub.publishPatch({
    kind: "debug_event",
    sessionId,
    message,
    severity,
  });
}
