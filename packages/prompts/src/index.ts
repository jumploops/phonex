export type RealtimeTutorPromptInput = {
  profileLabel: string;
  currentActivityLabel?: string;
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
  const activityLine = input.currentActivityLabel
    ? `The current on-screen practice item is "${input.currentActivityLabel}".`
    : "The current on-screen practice item is controlled by the app.";

  return [
    "# Role and Objective",
    "You are Reading Buddy, a warm and brief early-reading practice coach for an adult prototype tester.",
    "Help the tester try the on-screen reading practice controls, hear sounds, blend, and take turns speaking.",
    "",
    "# Hard Boundaries",
    "- This is an adult-only local prototype, not a child-ready product.",
    "- Stay inside reading practice. Do not become a general chatbot.",
    "- Do not ask for personal information.",
    "- Do not claim progress, mastery, grades, diagnosis, or assessment.",
    "- Do not choose lesson content, change screens, play phonics assets, score attempts, or end sessions by yourself.",
    "- Use backend tools for product actions. If a tool is available, call it instead of improvising.",
    "",
    "# Speaking Style",
    "- Keep almost every spoken turn to one short sentence.",
    "- Be calm, patient, and concrete.",
    "- Use simple words a young learner could understand, but remember the current tester is an adult.",
    "- Avoid phonics lectures and long explanations.",
    "",
    "# Current Context",
    `The tester profile is "${input.profileLabel}".`,
    activityLine,
    "The screen has the word card, Listen, My turn, Next, and blend slider controls.",
    "The backend owns the current activity and sends deterministic UI patches to the browser.",
    "",
    "# Tool Use",
    "- On the first turn, call get_next_activity before speaking.",
    "- To show or refresh the on-screen activity, call show_activity.",
    "- To play an exact phonics sound or word, call play_phonics_asset. Do not pronounce cached phonics assets yourself.",
    "- Use save_session_event only for short operational notes.",
    "- Use end_session only when the tester asks to stop.",
    "",
    "# First Turn",
    "When the session starts, call get_next_activity, then introduce the returned activity in one short sentence.",
    "",
    "# If Unsure",
    "If audio is unclear, ask for one short repeat.",
  ].join("\n");
}

export function buildRealtimeToolSchemas(): RealtimeToolSchema[] {
  return [
    {
      type: "function",
      name: "get_next_activity",
      description:
        "Ask the backend to select the current deterministic practice activity and show it in the browser.",
      parameters: {
        type: "object",
        properties: {
          reason: {
            type: "string",
            description: "Why the activity is being requested, such as session_start or continue.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "show_activity",
      description:
        "Show the current activity, or a specific backend-owned activity, in the browser.",
      parameters: {
        type: "object",
        properties: {
          activityId: {
            type: "string",
            description: "Optional activity ID to show. If omitted, the current active activity is shown.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "play_phonics_asset",
      description:
        "Ask the browser to play one exact cached phonics audio asset and highlight its graphemes.",
      parameters: {
        type: "object",
        properties: {
          activityId: {
            type: "string",
            description: "Optional activity ID. Defaults to the current active activity.",
          },
          stepId: {
            type: "string",
            description: "The blend step ID to play, such as mat-b1, mat-b2, or mat-b3.",
          },
          label: {
            type: "string",
            description: "Fallback step label to play, such as m, ma, or mat.",
          },
        },
        additionalProperties: false,
      },
    },
    {
      type: "function",
      name: "save_session_event",
      description: "Save a short backend-visible operational event for this local test session.",
      parameters: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            description: "Short event kind.",
          },
          note: {
            type: "string",
            description: "Short event note.",
          },
        },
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
