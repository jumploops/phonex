export type RealtimeTutorPromptInput = {
  profileLabel: string;
  currentActivityLabel?: string;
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
  tool_choice: "none";
  tools: [];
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
    "- Do not choose new lesson content or score attempts. Those decisions will be backend tools in later milestones.",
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
    "",
    "# First Turn",
    "When the session starts, greet the tester in one short sentence and invite them to use Listen or the slider.",
    "",
    "# If Unsure",
    "If audio is unclear, ask for one short repeat.",
  ].join("\n");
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
    tool_choice: "none",
    tools: [],
  };
}
