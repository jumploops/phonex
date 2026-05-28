import { createHash } from "node:crypto";

import WebSocket from "ws";

import {
  buildRealtimeTutorInstructions,
  buildRealtimeToolSchemas,
} from "@phonex/prompts";
import type { PracticeStateSnapshot, PracticeTurnState } from "@phonex/shared/api";

import { env } from "../env.js";
import { DEV_PROFILE_ID } from "./practice.js";
import { getPracticeStateSnapshot } from "./practiceState.js";
import {
  dispatchRealtimeTool,
  type RealtimeToolDispatchResult,
} from "./realtimeTools.js";
import { sessionEventHub } from "./sessionEvents.js";

type SidebandConnection = {
  activeResponseId: string | null;
  callId: string;
  canceledResponseIds: Set<string>;
  pendingFunctionCallsByCallId: Map<string, FunctionCallEvent>;
  pendingResponseContexts: ResponseContext[];
  processedCallIds: Set<string>;
  responseContextsById: Map<string, ResponseContext>;
  sessionId: string;
  socket: WebSocket;
};

type ResponseContext = {
  doneCue?: string | undefined;
  doneTurnState?: PracticeTurnState | undefined;
  reason: string;
  stateRevision?: number | undefined;
};

type FunctionCallEvent = {
  argumentsText: string;
  providerCallId: string;
  toolName: string;
};

type SessionUpdateReason = "app_audio_complete" | "override_handoff" | "sideband_open";

const sidebandsBySession = new Map<string, SidebandConnection>();

export function startRealtimeSideband(input: {
  callId: string;
  currentState?: PracticeStateSnapshot;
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
    activeResponseId: null,
    callId: input.callId,
    canceledResponseIds: new Set<string>(),
    pendingFunctionCallsByCallId: new Map<string, FunctionCallEvent>(),
    pendingResponseContexts: [],
    processedCallIds: new Set<string>(),
    responseContextsById: new Map<string, ResponseContext>(),
    sessionId: input.sessionId,
    socket,
  };

  sidebandsBySession.set(input.sessionId, connection);

  socket.on("open", () => {
    publishSidebandDebug(input.sessionId, "Realtime sideband connected.");
    sendSessionUpdate(connection, input.currentState, "sideband_open");
    sendStartResponse(connection, input.currentState);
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
      publishSidebandDebug(input.sessionId, "Realtime sideband closed.", "warning");
    }
  });

  socket.on("error", (error) => {
    publishSidebandDebug(input.sessionId, `Realtime sideband error: ${error.message}`, "error");
  });
}

function safetyIdentifierForSession(sessionId: string): string {
  return createHash("sha256").update(`phonex:${sessionId}`).digest("hex");
}

export async function sendRealtimeOverrideHandoff(input: {
  direction: "next" | "previous";
  sessionId: string;
}): Promise<void> {
  const connection = sidebandsBySession.get(input.sessionId);
  if (!connection || connection.socket.readyState !== WebSocket.OPEN) return;

  const currentState = await getPracticeStateSnapshot({
    sessionId: input.sessionId,
    nextExpectedAction: "get_current_activity",
  });
  const currentWord = currentState.currentActivity?.word ?? "the current item";

  sendResponseCancelAndClear(connection);
  sendSessionUpdate(connection, currentState, "override_handoff");
  sendResponseCreate(
    connection,
    [
      `Manual ${input.direction} override: the tester changed the activity.`,
      `The authoritative current item is "${currentWord}" at stateRevision ${currentState.stateRevision}.`,
      "Forget older current items. Call get_current_activity with this stateRevision, then model_current_activity if modeling is needed.",
    ].join(" "),
    "override_handoff",
  );
  publishSidebandDebug(
    input.sessionId,
    `Realtime override handoff sent: ${input.direction}, revision ${currentState.stateRevision}, word ${currentWord}.`,
  );
}

export async function sendRealtimeAppAudioCompleteHandoff(input: {
  activityId: string;
  sequenceId: string;
  sessionId: string;
}): Promise<void> {
  const connection = sidebandsBySession.get(input.sessionId);
  if (!connection || connection.socket.readyState !== WebSocket.OPEN) return;

  const currentState = await getPracticeStateSnapshot({
    sessionId: input.sessionId,
    nextExpectedAction: "advance_after_success",
  });
  const currentActivityId = currentState.currentActivity?.id;
  if (currentActivityId && currentActivityId !== input.activityId) {
    publishSidebandDebug(
      input.sessionId,
      `Ignored app-audio completion for stale activity ${input.activityId}; current activity is ${currentActivityId}.`,
      "warning",
    );
    return;
  }

  const target = currentState.learnerTarget?.expectedAttemptCue ?? "the current target";
  const learnerPrompt = "Now it's your turn.";

  sendSessionUpdate(connection, currentState, "app_audio_complete");
  sendResponseCreate(
    connection,
    [
      `The app finished playing sequence ${input.sequenceId}.`,
      `The authoritative learner target is "${target}".`,
      `Say exactly this short invite now, with no extra words: "${learnerPrompt}"`,
      "Then wait for exactly one learner attempt.",
      "Do not call advance_after_success until after the learner speaks.",
    ].join(" "),
    "post_model_invite",
    {
      doneCue: "Your turn.",
      doneTurnState: "listening_for_attempt",
      stateRevision: currentState.stateRevision,
    },
  );
  publishSidebandDebug(
    input.sessionId,
    `Realtime app-audio completion handoff sent for ${target}, revision ${currentState.stateRevision}.`,
  );
}

function sendSessionUpdate(
  connection: SidebandConnection,
  currentState?: PracticeStateSnapshot,
  reason: SessionUpdateReason = "sideband_open",
): void {
  const promptInput: { currentState?: PracticeStateSnapshot; profileLabel: string } = {
    profileLabel: DEV_PROFILE_ID,
  };
  if (currentState) {
    promptInput.currentState = currentState;
  }
  const instructions = buildRealtimeTutorInstructions(promptInput);
  const tools = buildRealtimeToolSchemas();

  connection.socket.send(
    JSON.stringify({
      type: "session.update",
      session: {
        type: "realtime",
        instructions,
        tools,
        tool_choice: "auto",
      },
    }),
  );
  publishPromptLog(connection, {
    currentState,
    instructions,
    reason,
    toolNames: tools.map((tool) => tool.name),
  });
}

function sendStartResponse(
  connection: SidebandConnection,
  currentState?: PracticeStateSnapshot,
): void {
  const revision = currentState?.stateRevision;
  sendResponseCreate(
    connection,
    [
      "Start the practice session now.",
      `First call get_current_activity${typeof revision === "number" ? ` with stateRevision ${revision}` : ""} and reason session_start.`,
      "Do not speak before get_current_activity returns.",
      "After the tool result is available, say its startup spokenPrompt exactly if provided, with no extra words, then call model_current_activity for the returned current state.",
      "Never say the activity or audio is still loading.",
    ].join(" "),
    "session_start",
    {
      stateRevision: revision,
    },
  );
}

function sendResponseCreate(
  connection: SidebandConnection,
  text?: string,
  reason = "tool_followup",
  context: Omit<ResponseContext, "reason"> = {},
): void {
  const responseContext: ResponseContext = {
    reason,
    ...context,
  };
  connection.pendingResponseContexts.push(responseContext);
  connection.socket.send(
    JSON.stringify({
      type: "response.create",
      response: {
        output_modalities: ["audio"],
        metadata: {
          phonex_session_id: connection.sessionId,
          phonex_response_reason: reason,
          ...(typeof context.stateRevision === "number"
            ? { phonex_state_revision: String(context.stateRevision) }
            : {}),
        },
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
  publishSidebandDebug(connection.sessionId, `Realtime response.create sent: ${reason}.`);
}

async function handleSidebandMessage(
  connection: SidebandConnection,
  message: string,
): Promise<void> {
  if (sidebandsBySession.get(connection.sessionId) !== connection) {
    return;
  }

  const event = parseRealtimeEvent(message);
  trackResponseState(connection, event);

  const functionCalls = extractFunctionCalls(connection, event);

  if (functionCalls.length === 0) return;

  for (const functionCall of functionCalls) {
    await handleFunctionCall(connection, functionCall);
  }
}

async function handleFunctionCall(
  connection: SidebandConnection,
  functionCall: FunctionCallEvent,
): Promise<void> {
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
        output: JSON.stringify(serializableToolResult(result)),
      },
    }),
  );
  if (result.createFollowupResponse) {
    const followup = followupInstructionForTool(functionCall.toolName, result);
    if (followup) {
      sendResponseCreate(connection, followup.text, followup.reason, {
        doneCue: followup.doneCue,
        doneTurnState: followup.doneTurnState,
        stateRevision: result.currentState.stateRevision,
      });
    } else {
      publishSidebandDebug(
        connection.sessionId,
        `Realtime follow-up suppressed after ${functionCall.toolName}; no spoken follow-up was needed.`,
      );
    }
  } else {
    publishSidebandDebug(
      connection.sessionId,
      `Realtime follow-up suppressed after ${functionCall.toolName}.`,
    );
  }
}

function followupInstructionForTool(
  toolName: string,
  result: RealtimeToolDispatchResult,
): (ResponseContext & { text: string }) | undefined {
  const revision = result.currentState.stateRevision;
  const target = result.currentState.learnerTarget?.expectedAttemptCue ?? "the current target";
  const learnerPrompt = result.currentState.learnerTarget?.learnerPrompt ?? "Your turn.";
  const reason = `tool_followup:${toolName}`;

  if (result.staleRequest) {
    return {
      reason,
      stateRevision: revision,
      text: [
        "The previous tool result says the request was stale.",
        `Call get_current_activity with stateRevision ${revision} before doing anything else.`,
        "Do not say syncing, loading, or tool names out loud.",
      ].join(" "),
    };
  }

  if (toolName === "get_current_activity") {
    return {
      reason,
      stateRevision: revision,
      text: [
        "get_current_activity returned the authoritative current state.",
        result.spokenPrompt
          ? `Say exactly this learner-facing startup text once, with no extra words: "${result.spokenPrompt}"`
          : "Do not give a spoken status update.",
        `Then immediately call model_current_activity with stateRevision ${revision}.`,
        `The learner target is "${target}".`,
        "Do not say syncing, loading, waiting on my side, or tool names out loud.",
      ].join(" "),
    };
  }

  if (toolName === "advance_after_success") {
    if (result.currentState.nextExpectedAction === "model_current_activity") {
      return {
        reason,
        stateRevision: revision,
        text: [
          result.spokenPrompt
            ? `Say this brief learner-facing feedback once: "${result.spokenPrompt}"`
            : "Give one brief learner-facing acknowledgement.",
          `Then immediately call model_current_activity with stateRevision ${revision}.`,
          "Do not say syncing, loading, waiting on my side, or tool names out loud.",
        ].join(" "),
      };
    }

    return {
      doneCue: "Your turn.",
      doneTurnState: "listening_for_attempt",
      reason,
      stateRevision: revision,
      text: [
        `Say only this learner-facing prompt: "${result.spokenPrompt ?? learnerPrompt}"`,
        "Then wait for the learner attempt.",
        "Do not call advance_after_success again until after the learner speaks.",
        "Do not say syncing, loading, waiting on my side, or tool names out loud.",
      ].join(" "),
    };
  }

  if (result.spokenPrompt) {
    return {
      reason,
      stateRevision: revision,
      text: [
        `Say only this learner-facing prompt: "${result.spokenPrompt}"`,
        "Then follow the backend currentState nextExpectedAction.",
        "Do not say syncing, loading, waiting on my side, or tool names out loud.",
      ].join(" "),
    };
  }

  return undefined;
}

function sendResponseCancelAndClear(connection: SidebandConnection): void {
  const canceledResponseId = connection.activeResponseId;
  if (canceledResponseId) {
    connection.canceledResponseIds.add(canceledResponseId);
    connection.responseContextsById.delete(canceledResponseId);
  }
  connection.activeResponseId = null;
  connection.pendingFunctionCallsByCallId.clear();
  connection.pendingResponseContexts = [];
  connection.socket.send(
    JSON.stringify({
      type: "response.cancel",
      ...(canceledResponseId
        ? {
            response_id: canceledResponseId,
          }
        : {}),
    }),
  );
  connection.socket.send(
    JSON.stringify({
      type: "output_audio_buffer.clear",
    }),
  );
}

function serializableToolResult(
  result: RealtimeToolDispatchResult,
): Omit<RealtimeToolDispatchResult, "createFollowupResponse"> {
  const { createFollowupResponse: _createFollowupResponse, ...serializable } = result;
  return serializable;
}

function trackResponseState(
  connection: SidebandConnection,
  event: Record<string, unknown>,
): void {
  if (event.type === "response.created") {
    const response = event.response;
    if (response && typeof response === "object") {
      const responseRecord = response as Record<string, unknown>;
      const responseId = stringField(responseRecord, "id");
      if (responseId) {
        const pendingContext = connection.pendingResponseContexts.shift();
        const metadataContext = responseContextFromMetadata(responseRecord);
        const context = mergeResponseContexts(pendingContext, metadataContext);
        connection.activeResponseId = responseId;
        connection.responseContextsById.set(responseId, context);
        publishSidebandDebug(
          connection.sessionId,
          `Realtime response.created: ${context.reason}.`,
        );
      }
    }
    return;
  }

  if (event.type === "response.done") {
    const response = event.response;
    if (!response || typeof response !== "object") {
      connection.activeResponseId = null;
      return;
    }

    const responseRecord = response as Record<string, unknown>;
    const responseId = stringField(responseRecord, "id");
    const status = stringField(responseRecord, "status");
    const context =
      (responseId ? connection.responseContextsById.get(responseId) : undefined) ??
      responseContextFromMetadata(responseRecord) ??
      ({ reason: "provider_response" } satisfies ResponseContext);
    if (!responseId || responseId === connection.activeResponseId) {
      connection.activeResponseId = null;
    }
    if (responseId) connection.responseContextsById.delete(responseId);

    if (responseId && connection.canceledResponseIds.delete(responseId)) {
      publishSidebandDebug(
        connection.sessionId,
        `Realtime response.done ignored for canceled response ${responseId}.`,
      );
      clearFunctionCallsForResponse(connection, responseRecord);
      return;
    }

    if (context.doneTurnState) {
      if (status && status !== "completed") {
        publishSidebandDebug(
          connection.sessionId,
          `Realtime response.done did not update turn state for ${context.reason}; status ${status}.`,
          "warning",
        );
        return;
      }

      sessionEventHub.publishPatch({
        kind: "set_turn_state",
        sessionId: connection.sessionId,
        ...(typeof context.stateRevision === "number"
          ? { stateRevision: context.stateRevision }
          : {}),
        state: context.doneTurnState,
        source: `sideband:${context.reason}_done`,
        ...(context.doneCue ? { cue: context.doneCue } : {}),
      });
      publishSidebandDebug(
        connection.sessionId,
        `Realtime response.done set turn state to ${context.doneTurnState} for ${context.reason}.`,
      );
      return;
    }

    publishSidebandDebug(
      connection.sessionId,
      `Realtime response.done observed for ${context.reason}; no turn-state patch.`,
    );
  }
}

function clearFunctionCallsForResponse(
  connection: SidebandConnection,
  response: Record<string, unknown>,
): void {
  const output = response.output;
  if (!Array.isArray(output)) return;

  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const itemRecord = item as Record<string, unknown>;
    if (itemRecord.type !== "function_call") continue;

    const providerCallId = stringField(itemRecord, "call_id");
    if (providerCallId) connection.pendingFunctionCallsByCallId.delete(providerCallId);
  }
}

function mergeResponseContexts(
  pendingContext: ResponseContext | undefined,
  metadataContext: ResponseContext | undefined,
): ResponseContext {
  return {
    reason: metadataContext?.reason ?? pendingContext?.reason ?? "provider_response",
    stateRevision: metadataContext?.stateRevision ?? pendingContext?.stateRevision,
    doneCue: pendingContext?.doneCue,
    doneTurnState: pendingContext?.doneTurnState,
  };
}

function responseContextFromMetadata(
  response: Record<string, unknown>,
): ResponseContext | undefined {
  const metadata = response.metadata;
  if (!metadata || typeof metadata !== "object") return undefined;

  const metadataRecord = metadata as Record<string, unknown>;
  const reason = stringField(metadataRecord, "phonex_response_reason");
  if (!reason) return undefined;

  return {
    reason,
    stateRevision: numericStringField(metadataRecord, "phonex_state_revision") ?? undefined,
  };
}

function numericStringField(record: Record<string, unknown>, field: string): number | null {
  const value = stringField(record, field);
  if (!value) return null;

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseRealtimeEvent(message: string): Record<string, unknown> {
  const parsed = JSON.parse(message) as unknown;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Realtime sideband event was not an object.");
  }

  return parsed as Record<string, unknown>;
}

function extractFunctionCalls(
  connection: SidebandConnection,
  event: Record<string, unknown>,
): FunctionCallEvent[] {
  if (event.type === "response.function_call_arguments.done") {
    const providerCallId = stringField(event, "call_id");
    const toolName = stringField(event, "name");
    const argumentsText = stringField(event, "arguments") ?? "{}";

    if (providerCallId && toolName) {
      bufferFunctionCall(connection, { argumentsText, providerCallId, toolName });
      publishSidebandDebug(
        connection.sessionId,
        `Realtime function call arguments buffered for ${toolName}.`,
      );
    }
    return [];
  }

  if (event.type === "response.output_item.done" || event.type === "conversation.item.done") {
    const item = event.item;
    if (!item || typeof item !== "object") return [];

    const itemRecord = item as Record<string, unknown>;
    if (itemRecord.type !== "function_call") return [];

    const functionCall = functionCallFromItem(connection, itemRecord);
    if (functionCall) {
      bufferFunctionCall(connection, functionCall);
      publishSidebandDebug(
        connection.sessionId,
        `Realtime function call item buffered for ${functionCall.toolName}; waiting for response.done.`,
      );
    }
    return [];
  }

  if (event.type === "response.done") {
    const response = event.response;
    if (!response || typeof response !== "object") return [];

    const responseRecord = response as Record<string, unknown>;
    const status = stringField(responseRecord, "status");
    if (status && status !== "completed") {
      clearFunctionCallsForResponse(connection, responseRecord);
      publishSidebandDebug(
        connection.sessionId,
        `Realtime function call dispatch skipped; response.done status was ${status}.`,
        "warning",
      );
      return [];
    }

    const output = responseRecord.output;
    if (!Array.isArray(output)) return [];

    const functionCalls: FunctionCallEvent[] = [];
    for (const item of output) {
      if (!item || typeof item !== "object") continue;
      const itemRecord = item as Record<string, unknown>;
      if (itemRecord.type !== "function_call") continue;

      const functionCall = functionCallFromItem(connection, itemRecord);
      if (!functionCall) continue;

      connection.pendingFunctionCallsByCallId.delete(functionCall.providerCallId);
      functionCalls.push(functionCall);
    }

    if (functionCalls.length > 0) {
      publishSidebandDebug(
        connection.sessionId,
        `Realtime response.done finalized ${functionCalls.length} function call(s).`,
      );
    }

    return functionCalls;
  }

  return [];
}

function bufferFunctionCall(
  connection: SidebandConnection,
  functionCall: FunctionCallEvent,
): void {
  connection.pendingFunctionCallsByCallId.set(functionCall.providerCallId, functionCall);
}

function functionCallFromItem(
  connection: SidebandConnection,
  itemRecord: Record<string, unknown>,
): FunctionCallEvent | null {
  const providerCallId = stringField(itemRecord, "call_id");
  if (!providerCallId) return null;

  const pending = connection.pendingFunctionCallsByCallId.get(providerCallId);
  const toolName = stringField(itemRecord, "name") ?? pending?.toolName;
  const argumentsText = stringField(itemRecord, "arguments") ?? pending?.argumentsText ?? "{}";

  if (!toolName) return null;

  return { providerCallId, toolName, argumentsText };
}

function stringField(record: Record<string, unknown>, field: string): string | null {
  const value = record[field];
  return typeof value === "string" ? value : null;
}

function publishPromptLog(
  connection: SidebandConnection,
  input: {
    currentState?: PracticeStateSnapshot | undefined;
    instructions: string;
    reason: SessionUpdateReason;
    toolNames: string[];
  },
): void {
  publishSidebandDebug(
    connection.sessionId,
    [
      "Realtime prompt log:",
      JSON.stringify(
        {
          reason: input.reason,
          profileLabel: DEV_PROFILE_ID,
          stateRevision: input.currentState?.stateRevision ?? null,
          currentActivity: input.currentState?.currentActivity ?? null,
          conductorPhase: input.currentState?.conductorPhase ?? null,
          learnerTarget: input.currentState?.learnerTarget ?? null,
          audioReadiness: input.currentState?.audioReadiness ?? null,
          nextExpectedAction: input.currentState?.nextExpectedAction ?? null,
          recentHistory: input.currentState?.recentHistory ?? [],
          toolNames: input.toolNames,
          instructions: input.instructions,
        },
        null,
        2,
      ),
    ].join("\n"),
  );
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
