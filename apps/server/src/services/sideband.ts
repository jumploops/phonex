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
  outboundToolOutputsByCallId: Map<string, OutboundToolOutputDebugRecord>;
  outputAudioStoppedResponseIds: Set<string>;
  pendingPostSpeechActionsByResponseId: Map<string, PostSpeechAction>;
  pendingFunctionCallsByCallId: Map<string, FunctionCallEvent>;
  pendingResponseContexts: ResponseContext[];
  processedCallIds: Set<string>;
  responseContextsById: Map<string, ResponseContext>;
  sessionId: string;
  socket: WebSocket;
  toolCallHistoryByCallId: Map<string, FunctionCallEvent>;
};

type ResponseContext = {
  afterOutputAudioStopped?: PostSpeechAction | undefined;
  doneCue?: string | undefined;
  doneTurnState?: PracticeTurnState | undefined;
  reason: string;
  stateRevision?: number | undefined;
};

type PostSpeechAction =
  | {
      action: "model_current_activity";
      activityId?: string | undefined;
      stateRevision: number;
    }
  | {
      action: "set_listening";
      cue?: string | undefined;
      stateRevision?: number | undefined;
    }
  | {
      action: "recover_mixed_function_call";
      functionCall: FunctionCallEvent;
    };

type FunctionCallEvent = {
  argumentsText: string;
  itemId?: string | undefined;
  providerCallId: string;
  responseId?: string | undefined;
  sources: string[];
  toolName: string;
};

type FunctionCallExtraction = {
  functionCalls: FunctionCallEvent[];
};

type OutboundToolOutputDebugRecord = {
  call: FunctionCallEvent;
  createFollowupResponse: boolean;
  outputLength: number;
  resultOk: boolean;
  resultStateRevision: number;
  sentAt: string;
  socketReadyState: number;
};

type SessionUpdateReason = "app_audio_complete" | "override_handoff" | "sideband_open";

const APP_AUDIO_TO_COACH_DELAY_MS = 350;
const COACH_TO_APP_AUDIO_DELAY_MS = 450;
const TOOL_CALL_DEBUG_HISTORY_LIMIT = 40;

const sidebandsBySession = new Map<string, SidebandConnection>();
let conductorToolCallCounter = 0;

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
    outboundToolOutputsByCallId: new Map<string, OutboundToolOutputDebugRecord>(),
    outputAudioStoppedResponseIds: new Set<string>(),
    pendingPostSpeechActionsByResponseId: new Map<string, PostSpeechAction>(),
    pendingFunctionCallsByCallId: new Map<string, FunctionCallEvent>(),
    pendingResponseContexts: [],
    processedCallIds: new Set<string>(),
    responseContextsById: new Map<string, ResponseContext>(),
    sessionId: input.sessionId,
    socket,
    toolCallHistoryByCallId: new Map<string, FunctionCallEvent>(),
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

  sendResponseCancelAndClear(connection);
  sendSessionUpdate(connection, currentState, "override_handoff");
  sendGuidedModelingResponse(connection, currentState, {
    reason: "override_handoff",
    spokenText: `Okay, let's practice ${learnerTargetPhrase(currentState)}.`,
  });
  publishSidebandDebug(
    input.sessionId,
    `Realtime override handoff sent: ${input.direction}, revision ${currentState.stateRevision}, word ${currentState.currentActivity?.word ?? "none"}.`,
  );
}

export async function sendRealtimeAppAudioCompleteHandoff(input: {
  activityId: string;
  sequenceId: string;
  sessionId: string;
}): Promise<void> {
  const connection = sidebandsBySession.get(input.sessionId);
  if (!connection || connection.socket.readyState !== WebSocket.OPEN) return;

  await delay(APP_AUDIO_TO_COACH_DELAY_MS);
  if (
    sidebandsBySession.get(input.sessionId) !== connection ||
    connection.socket.readyState !== WebSocket.OPEN
  ) {
    return;
  }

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
      afterOutputAudioStopped: {
        action: "set_listening",
        cue: "Your turn.",
        stateRevision: currentState.stateRevision,
      },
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
  if (currentState?.currentActivity) {
    sendGuidedModelingResponse(connection, currentState, {
      reason: "session_start",
      spokenText: startupSpokenPrompt(currentState),
    });
    return;
  }

  sendResponseCreate(
    connection,
    [
      "Start the practice session now.",
      "First call get_current_activity and reason session_start.",
      "Do not speak before get_current_activity returns.",
      "After the tool result is available, follow the backend spokenPrompt exactly if provided.",
      "Never say the activity or audio is still loading.",
    ].join(" "),
    "session_start_sync",
  );
}

function sendGuidedModelingResponse(
  connection: SidebandConnection,
  currentState: PracticeStateSnapshot,
  input: {
    reason: string;
    spokenText: string;
  },
): void {
  sendResponseCreate(
    connection,
    [
      `Say exactly this learner-facing text, with no extra words: "${input.spokenText}"`,
      "Do not call any tools in this response.",
      "The sideband conductor will play the app-owned practice sound after your audio finishes.",
    ].join(" "),
    input.reason,
    {
      afterOutputAudioStopped: {
        action: "model_current_activity",
        ...(currentState.currentActivity?.id ? { activityId: currentState.currentActivity.id } : {}),
        stateRevision: currentState.stateRevision,
      },
      stateRevision: currentState.stateRevision,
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
  publishProviderErrorDebug(connection, event);

  const responseState = trackResponseState(connection, event);
  if (responseState.skipFunctionCallDispatch) return;

  await handleOutputAudioStopped(connection, event);

  const extraction = extractFunctionCalls(connection, event);
  const functionCalls = extraction.functionCalls;

  if (functionCalls.length === 0) return;

  for (const functionCall of functionCalls) {
    await handleFunctionCall(connection, functionCall);
  }
}

async function handleFunctionCall(
  connection: SidebandConnection,
  functionCall: FunctionCallEvent,
): Promise<void> {
  if (connection.processedCallIds.has(functionCall.providerCallId)) {
    publishToolCallDebug(connection, "dispatch_skipped_duplicate", functionCall, {
      processedCallIds: Array.from(connection.processedCallIds).slice(-10),
    });
    return;
  }
  connection.processedCallIds.add(functionCall.providerCallId);
  connection.pendingFunctionCallsByCallId.delete(functionCall.providerCallId);

  publishToolCallDebug(connection, "dispatch_start", functionCall, {
    activeResponseId: connection.activeResponseId,
    socketReadyState: connection.socket.readyState,
  });

  const result = await dispatchFunctionCallBackend(connection, functionCall);
  const output = JSON.stringify(serializableToolResult(result));
  const outboundDebugRecord: OutboundToolOutputDebugRecord = {
    call: functionCall,
    createFollowupResponse: result.createFollowupResponse,
    outputLength: output.length,
    resultOk: result.ok,
    resultStateRevision: result.stateRevision,
    sentAt: new Date().toISOString(),
    socketReadyState: connection.socket.readyState,
  };
  rememberBoundedMap(
    connection.outboundToolOutputsByCallId,
    functionCall.providerCallId,
    outboundDebugRecord,
    TOOL_CALL_DEBUG_HISTORY_LIMIT,
  );
  publishToolCallDebug(connection, "function_call_output_send", functionCall, {
    createFollowupResponse: result.createFollowupResponse,
    outputLength: output.length,
    resultOk: result.ok,
    resultStateRevision: result.stateRevision,
    socketReadyState: connection.socket.readyState,
  });

  connection.socket.send(
    JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: functionCall.providerCallId,
        output,
      },
    }),
  );
  publishToolCallDebug(connection, "function_call_output_sent", functionCall, {
    outputLength: output.length,
    socketReadyState: connection.socket.readyState,
  });

  if (result.createFollowupResponse) {
    sendToolFollowupResponse(connection, functionCall.toolName, result);
  } else {
    publishSidebandDebug(
      connection.sessionId,
      `Realtime follow-up suppressed after ${functionCall.toolName}.`,
    );
  }
}

async function dispatchFunctionCallBackend(
  connection: SidebandConnection,
  functionCall: FunctionCallEvent,
): Promise<RealtimeToolDispatchResult> {
  return dispatchRealtimeTool({
    argumentsText: functionCall.argumentsText,
    providerCallId: functionCall.providerCallId,
    realtimeCallId: connection.callId,
    sessionId: connection.sessionId,
    toolName: functionCall.toolName,
  });
}

function sendToolFollowupResponse(
  connection: SidebandConnection,
  toolName: string,
  result: RealtimeToolDispatchResult,
): void {
  const followup = followupInstructionForTool(toolName, result);
  if (followup) {
    sendResponseCreate(connection, followup.text, followup.reason, {
      afterOutputAudioStopped: followup.afterOutputAudioStopped,
      doneCue: followup.doneCue,
      doneTurnState: followup.doneTurnState,
      stateRevision: result.currentState.stateRevision,
    });
  } else {
    publishSidebandDebug(
      connection.sessionId,
      `Realtime follow-up suppressed after ${toolName}; no spoken follow-up was needed.`,
    );
  }
}

async function handleOutputAudioStopped(
  connection: SidebandConnection,
  event: Record<string, unknown>,
): Promise<void> {
  if (event.type !== "output_audio_buffer.stopped") return;

  const responseId = stringField(event, "response_id");
  if (!responseId) return;
  connection.outputAudioStoppedResponseIds.add(responseId);

  const action = connection.pendingPostSpeechActionsByResponseId.get(responseId);
  if (!action) return;

  connection.pendingPostSpeechActionsByResponseId.delete(responseId);
  await executePostSpeechAction(connection, responseId, action);
}

async function executePostSpeechAction(
  connection: SidebandConnection,
  responseId: string,
  action: PostSpeechAction,
): Promise<void> {
  if (action.action === "set_listening") {
    sessionEventHub.publishPatch({
      kind: "set_turn_state",
      sessionId: connection.sessionId,
      ...(typeof action.stateRevision === "number"
        ? { stateRevision: action.stateRevision }
        : {}),
      state: "listening_for_attempt",
      source: "sideband:post_speech_set_listening",
      cue: action.cue ?? "Your turn.",
    });
    publishSidebandDebug(
      connection.sessionId,
      `Executed post-speech set_listening for response ${responseId}.`,
    );
    return;
  }

  if (action.action === "model_current_activity") {
    publishSidebandDebug(
      connection.sessionId,
      `Executing post-speech model_current_activity for response ${responseId} after ${COACH_TO_APP_AUDIO_DELAY_MS}ms.`,
    );
    await delay(COACH_TO_APP_AUDIO_DELAY_MS);
    if (
      sidebandsBySession.get(connection.sessionId) !== connection ||
      connection.socket.readyState !== WebSocket.OPEN
    ) {
      return;
    }

    const snapshot = await getPracticeStateSnapshot({
      sessionId: connection.sessionId,
      nextExpectedAction: "model_current_activity",
    });
    if (
      action.activityId &&
      snapshot.currentActivity?.id &&
      action.activityId !== snapshot.currentActivity.id
    ) {
      publishSidebandDebug(
        connection.sessionId,
        `Skipped post-speech model_current_activity for stale activity ${action.activityId}; current activity is ${snapshot.currentActivity.id}.`,
        "warning",
      );
      return;
    }
    if (snapshot.stateRevision !== action.stateRevision) {
      publishSidebandDebug(
        connection.sessionId,
        `Skipped post-speech model_current_activity for stale revision ${action.stateRevision}; current revision is ${snapshot.stateRevision}.`,
        "warning",
      );
      return;
    }

    const result = await dispatchRealtimeTool({
      argumentsText: JSON.stringify({
        stateRevision: action.stateRevision,
        reason: "conductor_post_speech",
      }),
      providerCallId: nextConductorCallId(action.action),
      publishUiPatches: true,
      realtimeCallId: connection.callId,
      sessionId: connection.sessionId,
      toolName: "model_current_activity",
    });

    const currentActivityId = result.currentState.currentActivity?.id;
    if (
      action.activityId &&
      currentActivityId &&
      action.activityId !== currentActivityId
    ) {
      publishSidebandDebug(
        connection.sessionId,
        `Post-speech model_current_activity resolved stale activity ${currentActivityId}; expected ${action.activityId}.`,
        "warning",
      );
    }
    return;
  }

  if (action.action === "recover_mixed_function_call") {
    await recoverMixedFunctionCall(connection, responseId, action.functionCall);
  }
}

async function recoverMixedFunctionCall(
  connection: SidebandConnection,
  responseId: string,
  functionCall: FunctionCallEvent,
): Promise<void> {
  if (!isRecoverableMixedFunctionCall(functionCall)) {
    publishToolCallDebug(connection, "mixed_recovery_skipped_unrecoverable", functionCall, {
      responseId,
    });
    return;
  }
  if (connection.processedCallIds.has(functionCall.providerCallId)) {
    publishToolCallDebug(connection, "mixed_recovery_skipped_duplicate", functionCall, {
      responseId,
      processedCallIds: Array.from(connection.processedCallIds).slice(-10),
    });
    return;
  }

  connection.processedCallIds.add(functionCall.providerCallId);
  connection.pendingFunctionCallsByCallId.delete(functionCall.providerCallId);
  publishToolCallDebug(connection, "mixed_recovery_dispatch_start", functionCall, {
    noProviderToolOutput: true,
    responseId,
  });

  const initialResult = await dispatchFunctionCallBackend(connection, functionCall);
  publishToolCallDebug(connection, "mixed_recovery_dispatch_done", functionCall, {
    createFollowupResponse: initialResult.createFollowupResponse,
    nextExpectedAction: initialResult.currentState.nextExpectedAction,
    noProviderToolOutput: true,
    resultOk: initialResult.ok,
    resultStateRevision: initialResult.stateRevision,
    staleRequest: initialResult.staleRequest,
  });

  const result = await maybeRebaseStaleMixedAdvance(
    connection,
    functionCall,
    initialResult,
  );

  if (result.createFollowupResponse) {
    sendToolFollowupResponse(connection, functionCall.toolName, result);
  } else {
    publishSidebandDebug(
      connection.sessionId,
      `Mixed recovery follow-up suppressed after ${functionCall.toolName}.`,
    );
  }
}

async function maybeRebaseStaleMixedAdvance(
  connection: SidebandConnection,
  functionCall: FunctionCallEvent,
  result: RealtimeToolDispatchResult,
): Promise<RealtimeToolDispatchResult> {
  if (
    functionCall.toolName !== "advance_after_success" ||
    !result.staleRequest ||
    !mixedAdvanceTargetsCurrentLearner(functionCall, result)
  ) {
    return result;
  }

  const argumentsJson = parseJsonRecord(functionCall.argumentsText);
  if (!argumentsJson) return result;

  const rebasedArguments = {
    ...argumentsJson,
    stateRevision: result.currentState.stateRevision,
    reason: appendReason(
      stringField(argumentsJson, "reason"),
      "rebased after stale mixed recovery",
    ),
  };
  const rebasedFunctionCall: FunctionCallEvent = {
    ...functionCall,
    argumentsText: JSON.stringify(rebasedArguments),
    providerCallId: nextConductorCallId("mixed_advance_rebase"),
    sources: mergeSources(functionCall.sources, ["mixed_recovery_rebased"]),
  };

  publishToolCallDebug(connection, "mixed_recovery_rebase_start", rebasedFunctionCall, {
    originalProviderCallId: functionCall.providerCallId,
    rebasedStateRevision: result.currentState.stateRevision,
  });

  const rebasedResult = await dispatchFunctionCallBackend(connection, rebasedFunctionCall);
  publishToolCallDebug(connection, "mixed_recovery_rebase_done", rebasedFunctionCall, {
    createFollowupResponse: rebasedResult.createFollowupResponse,
    nextExpectedAction: rebasedResult.currentState.nextExpectedAction,
    originalProviderCallId: functionCall.providerCallId,
    resultOk: rebasedResult.ok,
    resultStateRevision: rebasedResult.stateRevision,
    staleRequest: rebasedResult.staleRequest,
  });

  return rebasedResult;
}

function mixedAdvanceTargetsCurrentLearner(
  functionCall: FunctionCallEvent,
  result: RealtimeToolDispatchResult,
): boolean {
  const argumentsJson = parseJsonRecord(functionCall.argumentsText);
  const expected = argumentsJson ? stringField(argumentsJson, "expected") : null;
  const target = result.currentState.learnerTarget;
  if (!expected || !target) return false;

  const normalizedExpected = normalizePracticeText(expected);
  return (
    normalizedExpected === normalizePracticeText(target.expectedAttemptCue) ||
    normalizedExpected === normalizePracticeText(target.display)
  );
}

function appendReason(existing: string | null, suffix: string): string {
  if (!existing) return suffix;
  const combined = `${existing}; ${suffix}`;
  return combined.length > 240 ? combined.slice(0, 240) : combined;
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
    const retryPrompt = staleRecoveryPrompt(result);

    return {
      afterOutputAudioStopped: {
        action: "set_listening",
        cue: retryPrompt,
        stateRevision: revision,
      },
      reason,
      stateRevision: revision,
      text: [
        `Say only this learner-facing prompt: "${retryPrompt}"`,
        "Then wait for the learner attempt.",
        "Do not say syncing, loading, or tool names out loud.",
      ].join(" "),
    };
  }

  if (toolName === "get_current_activity") {
    const spokenText =
      result.spokenPrompt ?? `Let's practice ${learnerTargetPhrase(result.currentState)}.`;

    return {
      afterOutputAudioStopped: {
        action: "model_current_activity",
        ...(result.currentState.currentActivity?.id
          ? { activityId: result.currentState.currentActivity.id }
          : {}),
        stateRevision: revision,
      },
      reason,
      stateRevision: revision,
      text: [
        "get_current_activity returned the authoritative current state.",
        `Say exactly this learner-facing text once, with no extra words: "${spokenText}"`,
        "Do not call any tools in this response.",
        "The sideband conductor will play the app-owned practice sound after your audio finishes.",
        `The learner target is "${target}".`,
        "Do not say syncing, loading, waiting on my side, or tool names out loud.",
      ].join(" "),
    };
  }

  if (toolName === "advance_after_success") {
    if (result.currentState.nextExpectedAction === "model_current_activity") {
      const transitionPrompt = advanceTransitionPrompt(result);

      return {
        afterOutputAudioStopped: {
          action: "model_current_activity",
          ...(result.currentState.currentActivity?.id
            ? { activityId: result.currentState.currentActivity.id }
            : {}),
          stateRevision: revision,
        },
        reason,
        stateRevision: revision,
        text: [
          `Say exactly this learner-facing transition before doing anything else: "${transitionPrompt}"`,
          "Do not call any tools in this response.",
          "The sideband conductor will model the new activity after your audio finishes.",
          "Do not say syncing, loading, waiting on my side, or tool names out loud.",
        ].join(" "),
      };
    }

    return {
      afterOutputAudioStopped: {
        action: "set_listening",
        cue: "Your turn.",
        stateRevision: revision,
      },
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
      afterOutputAudioStopped: {
        action: "set_listening",
        cue: result.spokenPrompt,
        stateRevision: revision,
      },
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

function advanceTransitionPrompt(result: RealtimeToolDispatchResult): string {
  const feedback = result.spokenPrompt?.trim() || "Nice.";
  const targetPhrase = learnerTargetPhrase(result.currentState);

  return `${feedback} Now we're going to practice ${targetPhrase}.`;
}

function staleRecoveryPrompt(result: RealtimeToolDispatchResult): string {
  const target = result.currentState.learnerTarget;
  if (target?.learnerPrompt) {
    return `Let's try that again. ${target.learnerPrompt}`;
  }

  return `Let's try ${learnerTargetPhrase(result.currentState)} again.`;
}

function startupSpokenPrompt(currentState: PracticeStateSnapshot): string {
  return [
    "I'm Phonex, your reading buddy. Let's track your progress.",
    `Great, we're on ${learnerTargetPhrase(currentState)}, let's play the practice sound.`,
  ].join(" ");
}

function learnerTargetPhrase(currentState: RealtimeToolDispatchResult["currentState"]): string {
  const target = currentState.learnerTarget;
  if (!target) return "the next one";

  if (target.kind === "phoneme") {
    return `the letter ${target.display}`;
  }

  if (target.kind === "blend") {
    return target.display.length <= 2
      ? `the sound ${target.display}`
      : `the word ${target.display}`;
  }

  return `the word ${target.display}`;
}

function normalizePracticeText(value: string): string {
  return value.trim().toLowerCase();
}

function nextConductorCallId(action: string): string {
  conductorToolCallCounter += 1;
  return `conductor_${action}_${conductorToolCallCounter}`;
}

function sendResponseCancelAndClear(connection: SidebandConnection): void {
  const canceledResponseId = connection.activeResponseId;
  const canceledPostSpeechActionCount = connection.pendingPostSpeechActionsByResponseId.size;
  if (canceledResponseId) {
    connection.canceledResponseIds.add(canceledResponseId);
    connection.responseContextsById.delete(canceledResponseId);
  }
  connection.activeResponseId = null;
  connection.outputAudioStoppedResponseIds.clear();
  connection.pendingFunctionCallsByCallId.clear();
  connection.pendingPostSpeechActionsByResponseId.clear();
  connection.pendingResponseContexts = [];
  if (canceledPostSpeechActionCount > 0) {
    publishSidebandDebug(
      connection.sessionId,
      `Canceled ${canceledPostSpeechActionCount} pending post-speech conductor action(s).`,
      "warning",
    );
  }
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
): { skipFunctionCallDispatch: boolean } {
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
        if (context.afterOutputAudioStopped) {
          schedulePostSpeechAction(connection, responseId, context.afterOutputAudioStopped);
          publishSidebandDebug(
            connection.sessionId,
            `Scheduled post-speech action ${context.afterOutputAudioStopped.action} for ${context.reason}.`,
          );
        }
        publishSidebandDebug(
          connection.sessionId,
          `Realtime response.created: ${context.reason}.`,
        );
      }
    }
    return { skipFunctionCallDispatch: false };
  }

  if (event.type === "response.done") {
    const response = event.response;
    if (!response || typeof response !== "object") {
      connection.activeResponseId = null;
      return { skipFunctionCallDispatch: false };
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
      return { skipFunctionCallDispatch: true };
    }

    if (status && status !== "completed") {
      clearFunctionCallsForResponse(connection, responseRecord);
      if (context.doneTurnState) {
        publishSidebandDebug(
          connection.sessionId,
          `Realtime response.done did not update turn state for ${context.reason}; status ${status}.`,
          "warning",
        );
      }
      publishSidebandDebug(
        connection.sessionId,
        `Realtime function call dispatch skipped for ${context.reason}; response.done status was ${status}.`,
        "warning",
      );
      return { skipFunctionCallDispatch: true };
    }

    if (context.doneTurnState) {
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
      return { skipFunctionCallDispatch: false };
    }

    publishSidebandDebug(
      connection.sessionId,
      `Realtime response.done observed for ${context.reason}; no turn-state patch.`,
    );
  }

  return { skipFunctionCallDispatch: false };
}

function schedulePostSpeechAction(
  connection: SidebandConnection,
  responseId: string,
  action: PostSpeechAction,
): void {
  const existing = connection.pendingPostSpeechActionsByResponseId.get(responseId);
  if (existing) {
    publishSidebandDebug(
      connection.sessionId,
      `Replacing pending post-speech action ${existing.action} with ${action.action} for response ${responseId}.`,
      "warning",
    );
  }

  if (connection.outputAudioStoppedResponseIds.has(responseId)) {
    publishSidebandDebug(
      connection.sessionId,
      `Executing post-speech action ${action.action} immediately because output already stopped for response ${responseId}.`,
    );
    void executePostSpeechAction(connection, responseId, action);
    return;
  }

  connection.pendingPostSpeechActionsByResponseId.set(responseId, action);
}

function isRecoverableMixedFunctionCall(functionCall: FunctionCallEvent): boolean {
  return functionCall.toolName === "advance_after_success";
}

function clearFunctionCallsForResponse(
  connection: SidebandConnection,
  response: Record<string, unknown>,
): void {
  const responseId = stringField(response, "id");
  if (responseId) {
    connection.pendingPostSpeechActionsByResponseId.delete(responseId);
  }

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
    afterOutputAudioStopped: pendingContext?.afterOutputAudioStopped,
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

function parseJsonRecord(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function extractFunctionCalls(
  connection: SidebandConnection,
  event: Record<string, unknown>,
): FunctionCallExtraction {
  if (event.type === "output_audio_buffer.stopped") {
    return noFunctionCalls();
  }

  if (event.type === "response.function_call_arguments.done") {
    const providerCallId = stringField(event, "call_id");
    const itemId = stringField(event, "item_id") ?? undefined;
    const responseId = stringField(event, "response_id") ?? undefined;
    const toolName = stringField(event, "name");
    const argumentsText = stringField(event, "arguments") ?? "{}";

    if (providerCallId && toolName) {
      const functionCall = bufferFunctionCall(connection, {
        argumentsText,
        itemId,
        providerCallId,
        responseId,
        sources: [String(event.type)],
        toolName,
      });
      publishToolCallDebug(connection, "arguments_done_buffered", functionCall, {
        eventId: stringField(event, "event_id"),
        eventType: event.type,
      });
    } else {
      publishSidebandDebug(
        connection.sessionId,
        [
          "Realtime function-call arguments event missing required fields:",
          JSON.stringify(
            {
              eventId: stringField(event, "event_id"),
              eventType: event.type,
              providerCallId,
              itemId,
              responseId,
              toolName,
              argumentsLength: argumentsText.length,
            },
            null,
            2,
          ),
        ].join("\n"),
        "warning",
      );
    }
    return noFunctionCalls();
  }

  if (event.type === "response.output_item.done" || event.type === "conversation.item.done") {
    const item = event.item;
    if (!item || typeof item !== "object") return noFunctionCalls();

    const itemRecord = item as Record<string, unknown>;
    if (itemRecord.type !== "function_call") return noFunctionCalls();

    const responseId = stringField(event, "response_id") ?? undefined;
    const functionCall = functionCallFromItem(connection, itemRecord, responseId);
    if (functionCall) {
      const buffered = bufferFunctionCall(connection, {
        ...functionCall,
        sources: [String(event.type)],
      });
      publishToolCallDebug(connection, "item_done_buffered", buffered, {
        eventId: stringField(event, "event_id"),
        eventType: event.type,
      });
    } else {
      publishSidebandDebug(
        connection.sessionId,
        [
          "Realtime function-call item event missing dispatchable metadata:",
          JSON.stringify(
            {
              eventId: stringField(event, "event_id"),
              eventType: event.type,
              responseId,
              item: responseOutputSummary({ output: [itemRecord] })[0],
              pendingFunctionCalls: pendingFunctionCallSummaries(connection),
            },
            null,
            2,
          ),
        ].join("\n"),
        "warning",
      );
    }
    return noFunctionCalls();
  }

  if (event.type === "response.done") {
    const response = event.response;
    if (!response || typeof response !== "object") return noFunctionCalls();

    const responseRecord = response as Record<string, unknown>;
    const responseId = stringField(responseRecord, "id");
    const status = stringField(responseRecord, "status");
    if (status && status !== "completed") {
      clearFunctionCallsForResponse(connection, responseRecord);
      publishSidebandDebug(
        connection.sessionId,
        `Realtime function call dispatch skipped; response.done status was ${status}.`,
        "warning",
      );
      return noFunctionCalls();
    }

    const functionCalls = functionCallsFromResponse(connection, responseRecord);
    publishSidebandDebug(
      connection.sessionId,
      [
        "Realtime response.done tool-call summary:",
        JSON.stringify(
          {
            responseId,
            status,
            hasSpokenOutput: responseHasSpokenOutput(responseRecord),
            output: responseOutputSummary(responseRecord),
            pendingForResponse: responseId
              ? pendingFunctionCallSummaries(connection, responseId)
              : [],
            dispatchCalls: functionCalls.map(toolCallSummary),
          },
          null,
          2,
        ),
      ].join("\n"),
    );

    if (functionCalls.length > 0 && responseHasSpokenOutput(responseRecord)) {
      const recoverableFunctionCall = functionCalls.find(isRecoverableMixedFunctionCall);
      for (const functionCall of functionCalls) {
        if (functionCall.providerCallId !== recoverableFunctionCall?.providerCallId) {
          connection.pendingFunctionCallsByCallId.delete(functionCall.providerCallId);
        }
      }

      if (responseId && recoverableFunctionCall) {
        schedulePostSpeechAction(connection, responseId, {
          action: "recover_mixed_function_call",
          functionCall: recoverableFunctionCall,
        });
        publishToolCallDebug(
          connection,
          "mixed_spoken_tool_deferred_until_audio_stopped",
          recoverableFunctionCall,
          {
            responseId,
            noProviderToolOutput: true,
          },
        );
      } else {
        publishSidebandDebug(
          connection.sessionId,
          `Realtime skipped ${functionCalls.length} function call(s) from mixed spoken/tool response ${responseId ?? "unknown"} to avoid invalid provider tool output.`,
          "warning",
        );
      }
      return noFunctionCalls();
    }

    if (responseId) {
      publishSidebandDebug(
        connection.sessionId,
        functionCalls.length > 0
          ? `Realtime response.done observed for ${responseId}; dispatching ${functionCalls.length} function call(s).`
          : `Realtime response.done observed for ${responseId}; no function calls to dispatch.`,
      );
    }
    return { functionCalls };
  }

  return noFunctionCalls();
}

function noFunctionCalls(): FunctionCallExtraction {
  return {
    functionCalls: [],
  };
}

function responseHasSpokenOutput(response: Record<string, unknown>): boolean {
  const output = response.output;
  if (!Array.isArray(output)) return false;

  return output.some((item) => {
    if (!item || typeof item !== "object") return false;
    return (item as Record<string, unknown>).type === "message";
  });
}

function bufferFunctionCall(
  connection: SidebandConnection,
  functionCall: FunctionCallEvent,
): FunctionCallEvent {
  const previous =
    connection.pendingFunctionCallsByCallId.get(functionCall.providerCallId) ??
    connection.toolCallHistoryByCallId.get(functionCall.providerCallId);
  const merged: FunctionCallEvent = {
    argumentsText:
      functionCall.argumentsText && functionCall.argumentsText !== "{}"
        ? functionCall.argumentsText
        : previous?.argumentsText ?? functionCall.argumentsText,
    itemId: functionCall.itemId ?? previous?.itemId,
    providerCallId: functionCall.providerCallId,
    responseId: functionCall.responseId ?? previous?.responseId,
    sources: mergeSources(previous?.sources, functionCall.sources),
    toolName: functionCall.toolName || previous?.toolName || "unknown",
  };

  connection.pendingFunctionCallsByCallId.set(functionCall.providerCallId, merged);
  rememberBoundedMap(
    connection.toolCallHistoryByCallId,
    functionCall.providerCallId,
    merged,
    TOOL_CALL_DEBUG_HISTORY_LIMIT,
  );

  return merged;
}

function functionCallFromItem(
  connection: SidebandConnection,
  itemRecord: Record<string, unknown>,
  responseId?: string | undefined,
): FunctionCallEvent | null {
  const providerCallId = stringField(itemRecord, "call_id");
  if (!providerCallId) return null;

  const pending = connection.pendingFunctionCallsByCallId.get(providerCallId);
  const itemId = stringField(itemRecord, "id") ?? stringField(itemRecord, "item_id");
  const toolName = stringField(itemRecord, "name") ?? pending?.toolName;
  const argumentsText = stringField(itemRecord, "arguments") ?? pending?.argumentsText ?? "{}";

  if (!toolName) return null;

  return {
    providerCallId,
    itemId: itemId ?? pending?.itemId,
    responseId: responseId ?? pending?.responseId,
    sources: [],
    toolName,
    argumentsText,
  };
}

function functionCallsFromResponse(
  connection: SidebandConnection,
  response: Record<string, unknown>,
): FunctionCallEvent[] {
  const output = response.output;
  if (!Array.isArray(output)) return [];

  const functionCalls: FunctionCallEvent[] = [];
  const seenCallIds = new Set<string>();
  const responseId = stringField(response, "id") ?? undefined;
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const itemRecord = item as Record<string, unknown>;
    if (itemRecord.type !== "function_call") continue;

    const functionCall = functionCallFromItem(connection, itemRecord, responseId);
    if (functionCall && !seenCallIds.has(functionCall.providerCallId)) {
      const buffered = bufferFunctionCall(connection, {
        ...functionCall,
        sources: ["response.done.output"],
      });
      functionCalls.push(buffered);
      seenCallIds.add(functionCall.providerCallId);
    } else if (!functionCall) {
      publishSidebandDebug(
        connection.sessionId,
        [
          "Realtime response.done function-call output missing dispatchable metadata:",
          JSON.stringify(
            {
              responseId,
              item: responseOutputSummary({ output: [itemRecord] })[0],
              pendingFunctionCalls: pendingFunctionCallSummaries(connection, responseId),
            },
            null,
            2,
          ),
        ].join("\n"),
        "warning",
      );
    }
  }

  if (responseId) {
    for (const functionCall of connection.pendingFunctionCallsByCallId.values()) {
      if (
        functionCall.responseId === responseId &&
        !seenCallIds.has(functionCall.providerCallId)
      ) {
        functionCalls.push(functionCall);
        seenCallIds.add(functionCall.providerCallId);
      }
    }
  }

  return functionCalls;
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

function publishProviderErrorDebug(
  connection: SidebandConnection,
  event: Record<string, unknown>,
): void {
  if (event.type !== "error") return;

  const errorRecord = recordField(event, "error");
  const message =
    (errorRecord ? stringField(errorRecord, "message") : null) ??
    stringField(event, "error_message") ??
    "Realtime provider error.";
  const providerCallId = extractProviderCallId(message);
  const callHistory = providerCallId
    ? connection.toolCallHistoryByCallId.get(providerCallId)
    : undefined;
  const outboundToolOutput = providerCallId
    ? connection.outboundToolOutputsByCallId.get(providerCallId)
    : undefined;

  publishSidebandDebug(
    connection.sessionId,
    [
      "Realtime provider error debug:",
      JSON.stringify(
        {
          eventId: stringField(event, "event_id"),
          errorType:
            (errorRecord ? stringField(errorRecord, "type") : null) ??
            stringField(event, "error_type"),
          errorCode:
            (errorRecord ? stringField(errorRecord, "code") : null) ??
            stringField(event, "error_code"),
          message,
          providerCallId,
          matchedCallHistory: callHistory ? toolCallSummary(callHistory) : null,
          matchedOutboundToolOutput: outboundToolOutput
            ? outboundToolOutputSummary(outboundToolOutput)
            : null,
          activeResponseId: connection.activeResponseId,
          pendingFunctionCalls: pendingFunctionCallSummaries(connection),
          processedCallIds: Array.from(connection.processedCallIds).slice(-10),
          knownOutboundCallIds: Array.from(connection.outboundToolOutputsByCallId.keys()).slice(-10),
        },
        null,
        2,
      ),
    ].join("\n"),
    "error",
  );
}

function publishToolCallDebug(
  connection: SidebandConnection,
  label: string,
  functionCall: FunctionCallEvent,
  extra: Record<string, unknown> = {},
): void {
  publishSidebandDebug(
    connection.sessionId,
    [
      "Realtime tool-call debug:",
      JSON.stringify(
        {
          label,
          call: toolCallSummary(functionCall),
          activeResponseId: connection.activeResponseId,
          pendingFunctionCalls: pendingFunctionCallSummaries(connection),
          ...extra,
        },
        null,
        2,
      ),
    ].join("\n"),
  );
}

function pendingFunctionCallSummaries(
  connection: SidebandConnection,
  responseId?: string | undefined,
): Array<Record<string, unknown>> {
  return Array.from(connection.pendingFunctionCallsByCallId.values())
    .filter((functionCall) => !responseId || functionCall.responseId === responseId)
    .map(toolCallSummary);
}

function outboundToolOutputSummary(
  record: OutboundToolOutputDebugRecord,
): Record<string, unknown> {
  return {
    call: toolCallSummary(record.call),
    createFollowupResponse: record.createFollowupResponse,
    outputLength: record.outputLength,
    resultOk: record.resultOk,
    resultStateRevision: record.resultStateRevision,
    sentAt: record.sentAt,
    socketReadyState: record.socketReadyState,
  };
}

function toolCallSummary(functionCall: FunctionCallEvent): Record<string, unknown> {
  return {
    providerCallId: functionCall.providerCallId,
    toolName: functionCall.toolName,
    responseId: functionCall.responseId ?? null,
    itemId: functionCall.itemId ?? null,
    sources: functionCall.sources,
    argumentsLength: functionCall.argumentsText.length,
    argumentsPreview: truncateDebugValue(functionCall.argumentsText, 240),
  };
}

function responseOutputSummary(response: Record<string, unknown>): Array<Record<string, unknown>> {
  const output = response.output;
  if (!Array.isArray(output)) return [];

  return output.map((item) => {
    if (!item || typeof item !== "object") {
      return { type: typeof item };
    }

    const itemRecord = item as Record<string, unknown>;
    const argumentsText = stringField(itemRecord, "arguments");
    return {
      type: stringField(itemRecord, "type"),
      itemId: stringField(itemRecord, "id"),
      callId: stringField(itemRecord, "call_id"),
      name: stringField(itemRecord, "name"),
      hasArguments: typeof argumentsText === "string",
      argumentsLength: argumentsText?.length ?? null,
    };
  });
}

function mergeSources(
  previousSources: string[] | undefined,
  nextSources: string[],
): string[] {
  return Array.from(new Set([...(previousSources ?? []), ...nextSources]));
}

function rememberBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, limit: number): void {
  map.set(key, value);
  while (map.size > limit) {
    const oldestKey = map.keys().next().value as K | undefined;
    if (typeof oldestKey === "undefined") return;
    map.delete(oldestKey);
  }
}

function extractProviderCallId(message: string): string | null {
  const match = message.match(/Tool call ID '([^']+)' not found in conversation/);
  return match?.[1] ?? null;
}

function truncateDebugValue(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength)}...`;
}

function recordField(
  record: Record<string, unknown>,
  field: string,
): Record<string, unknown> | null {
  const value = record[field];
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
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

function delay(ms: number): Promise<void> {
  return new Promise((resolveDelay) => {
    setTimeout(resolveDelay, ms);
  });
}
