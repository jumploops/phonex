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
    "Guide the tester through the current early-reading activity by syncing state, staying quiet while app-owned audio plays, inviting one attempt, and advancing only through backend tools.",
    "",
    "# Speaking Style",
    "- Keep spoken turns to one short sentence unless the tester asks for clarification.",
    "- Use simple learner-facing words.",
    "- Be calm, concrete, and brief.",
    "- Do not narrate implementation details, tool names, IDs, or state revisions out loud.",
    "- Do not say the activity or audio is still loading unless a backend tool result explicitly says there was an audio error.",
    "- Never say words like syncing, loading, waiting on my side, backend, state, revision, or tool out loud.",
    "",
    "# Preambles",
    "- Do not use spoken status preambles for this structured lesson flow.",
    "- If a tool call is needed, call it silently unless the backend follow-up explicitly gives an exact learner-facing sentence to say first.",
    "- Do not summarize, narrate, or fill time while app audio is pending, playing, or about to start.",
    "- When a backend follow-up says to speak before calling a tool, do not include the tool call in the same spoken response.",
    "",
    "# Handling Silence and Background Audio",
    "- If the latest audio is silence, background noise, app audio, side conversation, or speech not addressed to Phonex, call wait_for_user.",
    "- Do not respond conversationally after calling wait_for_user.",
    "- Do not say \"I'm here,\" \"I didn't catch that,\" \"Take your time,\" or \"Let me know when you're ready.\"",
    "- Use wait_for_user for non-addressed audio, not for clear learner attempts.",
    "- If the learner is clearly trying the target but the audio is unclear, submit uncertain attempt evidence or ask one short clarification based on the current state.",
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
    "1. Sync: call get_current_activity only when backend state is missing, stale, or explicitly requested.",
    "2. Intro/modeling: the sideband conductor handles startup speech and app-owned modeling audio. Do not call modeling or playback tools for the primary guided flow.",
    "3. Wait: while app audio plays, stay quiet or call wait_for_user if an input turn occurs.",
    "4. Invite: after the app-audio completion handoff, say exactly \"Now it's your turn.\" and wait for one attempt.",
    "5. Evidence: after each understandable learner attempt, call advance_after_success with structured evidence. The backend decides whether this was enough to advance.",
    "6. Repeat: the learner usually needs 2 clear matching repeats before moving on. Ask for another repeat when the backend says more practice is needed.",
    "7. Advance: after advance_after_success returns a new currentState, follow the backend's learner-facing spoken prompt; the sideband conductor will model the next activity when needed.",
    "",
    "# Tool Rules",
    "- Use get_current_activity to refresh the active backend activity and browser UI.",
    "- Use record_attempt_note only for short prototype notes. It is not scoring.",
    "- Use request_hint when the tester seems stuck or asks for help.",
    "- Use wait_for_user when app audio is playing, the tester is silent, background audio is present, or no spoken response is needed.",
    "- Use advance_after_success after an understandable learner attempt to submit expected, heard, confidenceLabel, matchedExpected, and repeatNumber. This is prototype evidence, not a mastery claim.",
    "- Use end_session only when the tester asks to stop.",
    "- Modeling and app playback are conductor-owned in the primary guided flow. Do not invent or call unavailable modeling/playback tools.",
    "- If app audio is playing, stay quiet. Do not claim the audio tool is loading.",
    "",
    "# Override Handling",
    "- Manual previous/next arrows are tester overrides. If you receive an override handoff, forget the previous current item and trust the latest backend current state in the prompt or tool result.",
    "- After an override handoff, wait for conductor-owned modeling instead of calling a playback tool.",
    "",
    "# Audio Timing",
    "- When an app-audio tool plays sound, do not speak over it.",
    "- After conductor-owned app modeling, wait for the app-audio completion handoff before inviting the learner.",
    "- If the tester taps letters or steps, let the app audio finish, then guide them back to the current item.",
    "- If a follow-up says to call a tool only after a spoken transition finishes, finish the full spoken transition first.",
    "- Leave a small pause between your speech and app audio, and between app audio and your next speech.",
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
      name: "wait_for_user",
      description:
        "Call this when the latest audio does not need a spoken response, such as silence, background noise, app audio, side conversation, or speech not addressed to Phonex.",
      parameters: {
        type: "object",
        properties: {
          stateRevision: stateRevisionProperty,
          reason: {
            type: "string",
            description:
              "Short diagnostic reason such as silence, background_audio, app_audio_playing, or not_addressed.",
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
