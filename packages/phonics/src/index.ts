import { WordPlanSchema, type BlendStep, type GraphemePlan, type WordPlan } from "@phonex/shared/phonics";

type LetterPlan = Omit<GraphemePlan, "id" | "text" | "displayLabel"> & {
  text: string;
};

const LETTERS: Record<string, LetterPlan> = {
  a: { text: "a", phonemeKey: "AE", ipa: "/ae/", soundType: "vowel" },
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
