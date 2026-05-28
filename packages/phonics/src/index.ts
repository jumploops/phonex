import {
  WordPlanSchema,
  type BlendStep,
  type BlendStepAudioAssetKind,
  type GraphemePlan,
  type WordPlan,
} from "@phonex/shared/phonics";

type LetterPlan = Omit<GraphemePlan, "id" | "text" | "displayLabel"> & {
  text: string;
};

const LETTERS: Record<string, LetterPlan> = {
  a: { text: "a", phonemeKey: "AE", ipa: "/æ/", soundType: "vowel" },
  b: { text: "b", phonemeKey: "B", ipa: "/b/", soundType: "stop" },
  c: { text: "c", phonemeKey: "K", ipa: "/k/", soundType: "stop" },
  d: { text: "d", phonemeKey: "D", ipa: "/d/", soundType: "stop" },
  f: { text: "f", phonemeKey: "F", ipa: "/f/", soundType: "continuous" },
  h: { text: "h", phonemeKey: "H", ipa: "/h/", soundType: "continuous" },
  m: { text: "m", phonemeKey: "M", ipa: "/m/", soundType: "continuous" },
  n: { text: "n", phonemeKey: "N", ipa: "/n/", soundType: "continuous" },
  p: { text: "p", phonemeKey: "P", ipa: "/p/", soundType: "stop" },
  r: { text: "r", phonemeKey: "R", ipa: "/r/", soundType: "continuous" },
  s: { text: "s", phonemeKey: "S", ipa: "/s/", soundType: "continuous" },
  t: { text: "t", phonemeKey: "T", ipa: "/t/", soundType: "stop" },
};

const SEED_ORDER = [
  "m",
  "a",
  "t",
  "am",
  "at",
  "mat",
  "sat",
  "sam",
  "tap",
  "pat",
  "cat",
  "cap",
  "map",
] as const;

export const seedWordSequence = [...SEED_ORDER];

export const supportedPhonemeKeys = [...WordPlanSchema.shape.graphemes.element.shape.phonemeKey.options];

export type AudioRenderTargetSource = "blend_step" | "grapheme";

export type AudioRenderTarget = {
  debugPronunciationNote: string;
  displayLabel: string;
  graphemeIds: string[];
  inputText: string;
  instructions: string;
  kind: BlendStepAudioAssetKind;
  source: AudioRenderTargetSource;
  targetId: string;
};

const PHONEME_TTS_INPUTS: Record<GraphemePlan["phonemeKey"], string> = {
  AE: "ahh",
  B: "b",
  D: "d",
  F: "ffff",
  H: "hhh",
  K: "k",
  M: "mmmm",
  N: "nnnn",
  P: "p",
  R: "rrrr",
  S: "ssss",
  T: "t",
};

const SHORT_A_BLEND_TTS_INPUTS: Record<string, string> = {
  am: "am",
  at: "at",
  ca: "kah",
  ma: "mah",
  pa: "pah",
  sa: "sah",
  ta: "tah",
};

export function audioRenderTargetsForWordPlan(wordPlan: WordPlan): AudioRenderTarget[] {
  return [
    ...wordPlan.blendSteps.map((step) => audioRenderTargetForBlendStep(wordPlan, step)),
    ...wordPlan.graphemes.map((grapheme) => audioRenderTargetForGrapheme(wordPlan, grapheme)),
  ];
}

export function audioRenderTargetForBlendStep(
  wordPlan: WordPlan,
  step: BlendStep,
): AudioRenderTarget {
  const grapheme = graphemeForAudioTarget(wordPlan, step.graphemeIds.at(-1), step.id);

  if (step.audioAssetKind === "word_demo") {
    return {
      targetId: step.id,
      source: "blend_step",
      displayLabel: step.label,
      kind: step.audioAssetKind,
      graphemeIds: step.graphemeIds,
      inputText: wordPlan.displayWord,
      instructions: `Say only the word "${wordPlan.displayWord}" once, clearly and warmly for early reading practice.`,
      debugPronunciationNote: `Whole-word demo for ${wordPlan.displayWord}.`,
    };
  }

  if (step.audioAssetKind === "blend_demo") {
    const inputText = blendTtsInputForStep(step);
    return {
      targetId: step.id,
      source: "blend_step",
      displayLabel: step.label,
      kind: step.audioAssetKind,
      graphemeIds: step.graphemeIds,
      inputText,
      instructions:
        `Say only the short-a phonics blend "${step.label}" once. ` +
        `Use "${inputText}" as the pronunciation cue, keep it smooth, and do not say the letter names or extra words.`,
      debugPronunciationNote: `Short-a blend cue for ${step.label} in ${wordPlan.displayWord}.`,
    };
  }

  return {
    targetId: step.id,
    source: "blend_step",
    displayLabel: step.label,
    kind: step.audioAssetKind,
    graphemeIds: step.graphemeIds,
    inputText: phonemeTtsInputForGrapheme(grapheme),
    instructions: phonemeInstructions({
      grapheme,
      source: "blend step",
      wordPlan,
    }),
    debugPronunciationNote: `Phoneme cue for ${grapheme.text} in ${wordPlan.displayWord}.`,
  };
}

export function audioRenderTargetForGrapheme(
  wordPlan: WordPlan,
  grapheme: GraphemePlan,
): AudioRenderTarget {
  return {
    targetId: grapheme.id,
    source: "grapheme",
    displayLabel: grapheme.displayLabel,
    kind: "phoneme_demo",
    graphemeIds: [grapheme.id],
    inputText: phonemeTtsInputForGrapheme(grapheme),
    instructions: phonemeInstructions({
      grapheme,
      source: "letter tap",
      wordPlan,
    }),
    debugPronunciationNote: `Context sound for tapped ${grapheme.text} in ${wordPlan.displayWord}.`,
  };
}

function blendTtsInputForStep(step: BlendStep): string {
  return SHORT_A_BLEND_TTS_INPUTS[step.label.toLowerCase()] ?? step.label;
}

function phonemeTtsInputForGrapheme(grapheme: GraphemePlan): string {
  return PHONEME_TTS_INPUTS[grapheme.phonemeKey];
}

function phonemeInstructions(input: {
  grapheme: GraphemePlan;
  source: "blend step" | "letter tap";
  wordPlan: WordPlan;
}): string {
  const base =
    `Say only the ${input.grapheme.ipa} phonics sound for "${input.grapheme.text}" ` +
    `in "${input.wordPlan.displayWord}" as a ${input.source}. `;

  if (input.grapheme.soundType === "stop") {
    return (
      base +
      "Treat the input text as a phonics cue, not as text to read. Produce only the stop consonant sound with a crisp release, under half a second. Do not say the letter name. Do not add any vowel after it: no 'uh', no 'oo', no 'ee', and no extra word."
    );
  }

  if (input.grapheme.soundType === "vowel") {
    return (
      base +
      `Use the input text only as a sound cue for the short vowel in "${input.wordPlan.displayWord}". ` +
      "Say one brief sound under one second. Do not say cue words like 'as in', do not say the example word, do not say the letter name, and do not add words."
    );
  }

  return (
    base +
    "Gently stretch the sound for early reading practice, but keep it under one second. Do not say the letter name, repeat it, or add words."
  );
}

function graphemeForAudioTarget(
  wordPlan: WordPlan,
  graphemeId: string | undefined,
  targetId: string,
): GraphemePlan {
  const grapheme = wordPlan.graphemes.find((candidate) => candidate.id === graphemeId);

  if (!grapheme) {
    throw new Error(`Audio target ${targetId} references a missing grapheme.`);
  }

  return grapheme;
}

function graphemesForWord(word: string): GraphemePlan[] {
  return [...word].map((letter, index) => {
    const plan = LETTERS[letter];
    if (!plan) {
      throw new Error(`No v0 grapheme plan for letter: ${letter}`);
    }

    return {
      id: `${word}-g${index + 1}`,
      text: plan.text,
      phonemeKey: plan.phonemeKey,
      ipa: plan.ipa,
      soundType: plan.soundType,
      displayLabel: plan.text,
    };
  });
}

function blendStepsForWord(word: string, graphemes: GraphemePlan[]): BlendStep[] {
  if (graphemes.length === 1) {
    const firstGrapheme = graphemes[0];
    if (!firstGrapheme) {
      throw new Error(`No graphemes for word: ${word}`);
    }

    return [
      {
        id: `${word}-b1`,
        label: word,
        graphemeIds: [firstGrapheme.id],
        audioAssetKind: "phoneme_demo",
        recommendedPlayback: firstGrapheme.soundType === "stop" ? "pop" : "stretch",
      },
    ];
  }

  return graphemes.map((grapheme, index) => {
    const activeGraphemes = graphemes.slice(0, index + 1);
    const isFirst = index === 0;
    const isFinal = index === graphemes.length - 1;

    return {
      id: `${word}-b${index + 1}`,
      label: activeGraphemes.map((item) => item.text).join(""),
      graphemeIds: activeGraphemes.map((item) => item.id),
      audioAssetKind: isFirst ? "phoneme_demo" : isFinal ? "word_demo" : "blend_demo",
      recommendedPlayback: isFinal ? "tap" : "stretch",
    };
  });
}

function levelForWord(word: string): WordPlan["level"] {
  if (word.length === 1) return "letter_sound";
  if (word.length === 2) return "vc";
  return "cvc_short_a";
}

function requiredSkillsForWord(word: string): string[] {
  const skills = [...new Set([...word].map((letter) => `letter_sound_${letter}`))];
  if (word.includes("a")) skills.push("short_a");
  if (word.length === 2) skills.push("blend_vc");
  if (word.length === 3) skills.push("blend_cvc_short_a", "read_cvc_short_a");
  return skills;
}

function introducedSkillsForWord(word: string): string[] {
  if (word.length === 1) {
    return word === "a" ? ["letter_sound_a", "short_a"] : [`letter_sound_${word}`];
  }
  if (word.length === 2) return ["blend_vc"];
  return ["blend_cvc_short_a", "read_cvc_short_a"];
}

function teachingNotesForWord(word: string): string[] {
  const notes: string[] = [];
  if ([...word].some((letter) => LETTERS[letter]?.soundType === "stop")) {
    notes.push("Keep stop consonants quick and avoid adding an extra vowel sound.");
  }
  if (word.includes("a")) {
    notes.push("Use the short a sound.");
  }
  if (word.length > 1) {
    notes.push("Blend from left to right across the graphemes.");
  }
  return notes;
}

function makeWordPlan(word: (typeof SEED_ORDER)[number]): WordPlan {
  const normalized = word.toLowerCase();
  const graphemes = graphemesForWord(normalized);

  return {
    word: normalized,
    normalized,
    displayWord: normalized,
    level: levelForWord(normalized),
    decodable: true,
    graphemes,
    blendSteps: blendStepsForWord(normalized, graphemes),
    teachingNotes: teachingNotesForWord(normalized),
    requiredSkills: requiredSkillsForWord(normalized),
    introducedSkills: introducedSkillsForWord(normalized),
  };
}

export const seedWordPlans = SEED_ORDER.map((word) => WordPlanSchema.parse(makeWordPlan(word)));

export const seedWordPlanByNormalized = new Map(
  seedWordPlans.map((plan) => [plan.normalized, plan]),
);

export function getSeedWordPlanByIndex(index: number): WordPlan {
  const plan = seedWordPlans[index % seedWordPlans.length];
  if (!plan) {
    throw new Error(`No seed word plan at index: ${index}`);
  }

  return plan;
}

export function validateSeedWordPlans(): void {
  for (const plan of seedWordPlans) {
    const joined = plan.graphemes.map((grapheme) => grapheme.text).join("");
    if (joined !== plan.normalized) {
      throw new Error(`Seed word plan graphemes do not match ${plan.normalized}.`);
    }

    for (const step of plan.blendSteps) {
      for (const graphemeId of step.graphemeIds) {
        if (!plan.graphemes.some((grapheme) => grapheme.id === graphemeId)) {
          throw new Error(`Blend step ${step.id} references missing grapheme ${graphemeId}.`);
        }
      }
    }
  }
}
