export type RealtimeTutorPromptInput = {
  profileLabel: string;
  currentState?: RealtimePromptStateSnapshot;
};

export type RealtimePromptStateSnapshot = {
  sessionId: string;
  stateRevision: number;
  currentActivity: {
    id: string;
    sequenceIndex: number;
    status: string;
    phase: string;
    word: string;
    activeStepId: string | null;
    activeStepLabel: string | null;
    hintLevel: number;
  } | null;
  conductorPhase: string;
  learnerTarget: {
    kind: string;
    display: string;
    expectedAttemptCue: string;
    learnerPrompt: string;
    repeatTarget: number;
    completedRepeats: number;
  } | null;
  audioReadiness: {
    assetsReady: boolean;
    readyCount: number;
    requiredCount: number;
    appAudioState: string;
    lastEventId: string | null;
    lastEventAt: string | null;
    lastError: string | null;
  };
  recentHistory: Array<{
    activityId: string;
    sequenceIndex: number;
    status: string;
    phase: string;
    word: string;
    completedAt: string | null;
  }>;
  nextExpectedAction: string;
};

export type RealtimeToolSchema = {
  type: "function";
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
};

export type RealtimeSessionConfigInput = RealtimeTutorPromptInput & {
  model: string;
  voice: string;
};

export type RealtimeSessionConfig = {
  type: "realtime";
  model: string;
  audio: {
    input: {
      turn_detection: {
        type: "semantic_vad";
      };
    };
    output: {
      voice: string;
    };
  };
  instructions: string;
  output_modalities: ["audio"];
  tool_choice: "auto";
  tools: RealtimeToolSchema[];
};

export function buildRealtimeTutorInstructions(input: RealtimeTutorPromptInput): string {
  const stateLines = formatPracticeState(input.currentState);

  return [
    "# Role and Objective",
    "You are Phonex, a warm and brief early-reading practice coach for an adult prototype tester.",
    "Guide the tester through the current early-reading activity by syncing state, modeling sounds with app audio, inviting one attempt, and advancing only through backend tools.",
    "",
    "# Speaking Style",
    "- Keep spoken turns to one short sentence unless the tester asks for clarification.",
    "- Use simple learner-facing words.",
    "- Be calm, concrete, and brief.",
    "- Do not narrate implementation details, tool names, IDs, or state revisions out loud.",
    "- Do not say the activity or audio is still loading unless a backend tool result explicitly says there was an audio error.",
    "- Never say words like syncing, loading, waiting on my side, backend, state, revision, or tool out loud.",
    "",
    "# Authoritative State",
    `The tester profile is "${input.profileLabel}".`,
    ...stateLines,
    "- The backend current state is authoritative. Older activities in conversation history are background only.",
    "- Use the latest stateRevision from tool results when calling tools.",
    "- If a tool returns staleRequest=true, stop old guidance and continue from the returned currentState.",
    "- Never play, show, or coach an older activity from memory.",
    "- If learnerTarget is present, use learnerTarget.learnerPrompt for learner-facing speech. Do not say only \"the current item.\"",
    "- Do not read learnerTarget.expectedAttemptCue aloud when learnerPrompt avoids it; for stop consonants, the app audio models the exact sound.",
    "",
    "# Conversation Flow",
    "1. Sync: first call get_current_activity before speaking.",
    "2. Intro: after get_current_activity returns, say the exact startup spokenPrompt if the tool result gives one, with no extra words, then call model_current_activity.",
    "3. Model: call model_current_activity so the app plays and highlights the current sound sequence.",
    "4. Invite: after the app-audio completion handoff, say exactly \"Now it's your turn.\" and wait for one attempt.",
    "5. Evidence: after each understandable learner attempt, call advance_after_success with structured evidence. The backend decides whether this was enough to advance.",
    "6. Repeat: the learner usually needs 2 clear matching repeats before moving on. Ask for another repeat when the backend says more practice is needed.",
    "7. Advance: after advance_after_success returns a new currentState, continue from that state and model the new current activity.",
    "",
    "# Tool Rules",
    "- Use get_current_activity to refresh the active backend activity and browser UI.",
    "- Use model_current_activity to let the app model the current item. Do not pronounce exact phonics assets yourself.",
    "- Use play_current_step only for one current step when the tester asks to hear a specific sound again.",
    "- Use record_attempt_note only for short prototype notes. It is not scoring.",
    "- Use request_hint when the tester seems stuck or asks for help.",
    "- Use wait_for_student when app audio is playing, the tester is silent, or no spoken response is needed.",
    "- Use advance_after_success after an understandable learner attempt to submit expected, heard, confidenceLabel, matchedExpected, and repeatNumber. This is prototype evidence, not a mastery claim.",
    "- Use end_session only when the tester asks to stop.",
    "- If app audio is playing, stay quiet. Do not claim the audio tool is loading.",
    "",
    "# Override Handling",
    "- Manual previous/next arrows are tester overrides. If you receive an override handoff, forget the previous current item and call get_current_activity with the new revision.",
    "- After syncing an override, model the new current activity if modeling is needed.",
    "",
    "# Audio Timing",
    "- When an app-audio tool plays sound, do not speak over it.",
    "- After model_current_activity, wait for the app-audio completion handoff before inviting the learner.",
    "- If the tester taps letters or steps, let the app audio finish, then guide them back to the current item.",
    "",
    "# Hard Boundaries",
    "- This is an adult-only local prototype, not a child-ready product.",
    "- Stay inside reading practice. Do not become a general chatbot.",
    "- Do not ask for personal information.",
    "- Do not claim progress, mastery, grades, diagnosis, or assessment.",
    "- Backend tools own lesson content, UI actions, app audio, progression, scoring, and session end.",
  ].join("\n");
}

export function buildRealtimeToolSchemas(): RealtimeToolSchema[] {
  const stateRevisionProperty = {
    type: "number",
    description:
      "Latest stateRevision you have from the backend currentState. Omit only if you have not synced yet.",
  };

  return [
    {
      type: "function",
      name: "get_current_activity",
      description:
        "Use when starting, recovering from stale context, or refreshing the browser to the backend's current active activity. Do not use to advance.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          reason: {
            type: "string",
            description: "Why current state is being requested, such as session_start, override, or refresh.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "model_current_activity",
      description:
        "Use to have the app model the current activity by playing and highlighting the current sound sequence. Do not use old activity IDs.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          reason: {
            type: "string",
            description: "Short reason for modeling, such as first_model, retry, or after_override.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "play_current_step",
      description:
        "Use to replay one step from the current activity only. Provide stepId when known, otherwise label.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          stepId: {
            type: "string",
            description: "Current activity step ID, such as mat-b1, mat-b2, or mat-b3.",
          },
          label: {
            type: "string",
            description: "Current activity step label, such as m, ma, or mat.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "record_attempt_note",
      description:
        "Save a short prototype note about a learner attempt. This is diagnostic only and does not score or advance.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          outcome: {
            type: "string",
            description: "Short outcome label such as clear_success, unclear, retry_needed, or question.",
          },
          note: {
            type: "string",
            description: "Short note about what you heard.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "request_hint",
      description:
        "Use when the learner seems stuck or asks for help on the current activity. The backend returns current-state guidance.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          reason: {
            type: "string",
            description: "Short reason for the hint.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "wait_for_student",
      description:
        "Use when you should not speak now, usually while app audio is playing or after inviting a learner attempt.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          reason: {
            type: "string",
            description: "Short reason for waiting.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "advance_after_success",
      description:
        "Prototype-only attempt evidence and progression tool. Use after an understandable learner attempt; the backend decides whether repeat progress is enough to move on.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          expected: {
            type: "string",
            description:
              "The exact learnerTarget expectedAttemptCue or display value from the latest currentState.",
          },
          heard: {
            type: "string",
            description:
              "Short text for what you heard the learner attempt. Use unclear if not understandable.",
          },
          confidenceLabel: {
            type: "string",
            enum: ["clear", "partial", "unclear"],
            description: "How confident you are about what the learner said.",
          },
          matchedExpected: {
            type: "boolean",
            description: "Whether the heard attempt matched the expected target.",
          },
          repeatNumber: {
            type: "number",
            description:
              "The learner's attempted repeat number for this target, starting at 1.",
          },
          reason: {
            type: "string",
            description: "Optional short evidence-based note.",
          },
        },
        required: [
          "expected",
          "heard",
          "confidenceLabel",
          "matchedExpected",
          "repeatNumber",
        ],
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "end_session",
      description: "End the current local practice session when the tester asks to stop.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          reason: {
            type: "string",
            description: "Short reason the session is ending.",
          },
        },
        additionalProperties: false,
      },
    },
  ];
}

export function buildRealtimeSessionConfig(
  input: RealtimeSessionConfigInput,
): RealtimeSessionConfig {
  return {
    type: "realtime",
    model: input.model,
    audio: {
      input: {
        turn_detection: {
          type: "semantic_vad",
        },
      },
      output: {
        voice: input.voice,
      },
    },
    instructions: buildRealtimeTutorInstructions(input),
    output_modalities: ["audio"],
    tool_choice: "auto",
    tools: buildRealtimeToolSchemas(),
  };
}

function formatPracticeState(state: RealtimePromptStateSnapshot | undefined): string[] {
  if (!state) {
    return [
      "Current backend state is not loaded in the prompt yet. Call get_current_activity before speaking.",
    ];
  }

  const current = state.currentActivity
    ? [
        `Current item: "${state.currentActivity.word}"`,
        `Current activity ID: ${state.currentActivity.id}`,
        `Current phase: ${state.currentActivity.phase}`,
        `Current sequence index: ${state.currentActivity.sequenceIndex}`,
        `Active step: ${state.currentActivity.activeStepLabel ?? "none"}`,
      ]
    : ["Current item: none loaded"];
  const learnerTarget = state.learnerTarget
    ? [
        `Learner target: ${state.learnerTarget.expectedAttemptCue}`,
        `Learner display: ${state.learnerTarget.display}`,
        `Learner prompt: ${state.learnerTarget.learnerPrompt}`,
        `Repeat progress: ${state.learnerTarget.completedRepeats}/${state.learnerTarget.repeatTarget}`,
      ]
    : ["Learner target: none loaded"];
  const audioReadiness = [
    "Workflow note: follow the next expected action. This note is not learner-facing.",
    `Audio assets ready: ${state.audioReadiness.assetsReady ? "yes" : "no"} (${state.audioReadiness.readyCount}/${state.audioReadiness.requiredCount})`,
    `App audio state: ${state.audioReadiness.appAudioState}`,
  ];
  const history =
    state.recentHistory.length > 0
      ? state.recentHistory
          .map((item) => `${item.word} (${item.status}, sequence ${item.sequenceIndex})`)
          .join("; ")
      : "none";

  return [
    `Session ID: ${state.sessionId}`,
    `Current stateRevision: ${state.stateRevision}`,
    ...current,
    ...learnerTarget,
    ...audioReadiness,
    `Next expected action: ${state.nextExpectedAction}`,
    `Recent history for background only: ${history}`,
  ];
}
