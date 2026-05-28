import type {
  PracticeAudioReadiness,
  PracticeConductorPhase,
  PracticeLearnerTarget,
} from "@phonex/shared/api";
import type { WordPlan } from "@phonex/shared/phonics";

type AppAudioState = PracticeAudioReadiness["appAudioState"];

type RuntimeState = {
  phase: PracticeConductorPhase;
  repeatTarget: number;
  completedRepeats: number;
  audio: {
    state: AppAudioState;
    lastEventId: string | null;
    lastEventAt: string | null;
    lastError: string | null;
  };
  lastAttempt:
    | {
        expected: string;
        heard: string;
        confidenceLabel: "clear" | "partial" | "unclear";
        matchedExpected: boolean;
        repeatNumber: number;
      }
    | null;
};

export type PrototypeAttemptEvidence = {
  expected: string;
  heard: string;
  confidenceLabel: "clear" | "partial" | "unclear";
  matchedExpected: boolean;
  repeatNumber: number;
};

export type PrototypeAttemptResult = {
  completedRepeats: number;
  repeatTarget: number;
  shouldAdvance: boolean;
  spokenPrompt: string;
  outcome: "clear_repeat" | "needs_repeat" | "retry";
};

const runtimeByActivity = new Map<string, RuntimeState>();

export function setConductorPhase(input: {
  activityId: string;
  phase: PracticeConductorPhase;
  sessionId: string;
}): void {
  stateForActivity(input.sessionId, input.activityId).phase = input.phase;
}

export function conductorSnapshot(input: {
  activityId: string;
  readyCount: number;
  requiredCount: number;
  sessionId: string;
  wordPlan: WordPlan;
}): {
  audioReadiness: PracticeAudioReadiness;
  conductorPhase: PracticeConductorPhase;
  learnerTarget: PracticeLearnerTarget;
} {
  const state = stateForActivity(input.sessionId, input.activityId);

  return {
    conductorPhase: state.phase,
    learnerTarget: learnerTargetForWordPlan(input.wordPlan, {
      completedRepeats: state.completedRepeats,
      repeatTarget: state.repeatTarget,
    }),
    audioReadiness: {
      assetsReady: input.requiredCount === 0 || input.readyCount >= input.requiredCount,
      readyCount: input.readyCount,
      requiredCount: input.requiredCount,
      appAudioState: state.audio.state,
      lastEventId: state.audio.lastEventId,
      lastEventAt: state.audio.lastEventAt,
      lastError: state.audio.lastError,
    },
  };
}

export function recordAppAudioLifecycle(input: {
  activityId: string;
  error?: string | undefined;
  event: "started" | "completed" | "failed";
  sequenceId: string;
  sessionId: string;
}): void {
  const state = stateForActivity(input.sessionId, input.activityId);

  state.audio = {
    state: appAudioStateForEvent(input.event),
    lastEventId: input.sequenceId,
    lastEventAt: new Date().toISOString(),
    lastError: input.error ?? null,
  };

  if (input.event === "started") {
    state.phase = "app_audio_playing";
  } else if (input.event === "completed") {
    state.phase = "awaiting_attempt";
  } else {
    state.phase = "feedback";
  }
}

export function recordPrototypeAttemptEvidence(input: {
  activityId: string;
  evidence: PrototypeAttemptEvidence;
  sessionId: string;
  target: PracticeLearnerTarget;
}): PrototypeAttemptResult {
  const state = stateForActivity(input.sessionId, input.activityId);
  const evidence = input.evidence;
  state.phase = "evaluating";
  state.lastAttempt = evidence;

  const expectedMatchesTarget =
    normalizeAttemptText(evidence.expected) ===
      normalizeAttemptText(input.target.expectedAttemptCue) ||
    normalizeAttemptText(evidence.expected) === normalizeAttemptText(input.target.display);
  const clearMatch =
    expectedMatchesTarget && evidence.matchedExpected && evidence.confidenceLabel === "clear";

  if (clearMatch) {
    state.completedRepeats += 1;

    if (state.completedRepeats >= state.repeatTarget) {
      state.phase = "advancing";
      return {
        completedRepeats: state.completedRepeats,
        repeatTarget: state.repeatTarget,
        shouldAdvance: true,
        spokenPrompt: "Nice try. Let's do the next one.",
        outcome: "clear_repeat",
      };
    }

    state.phase = "awaiting_attempt";
    return {
      completedRepeats: state.completedRepeats,
      repeatTarget: state.repeatTarget,
      shouldAdvance: false,
      spokenPrompt: "Good. Say it one more time.",
      outcome: "needs_repeat",
    };
  }

  if (evidence.confidenceLabel !== "clear" || !evidence.matchedExpected) {
    state.repeatTarget = Math.max(state.repeatTarget, 3);
  }

  state.phase = "awaiting_attempt";
  return {
    completedRepeats: state.completedRepeats,
    repeatTarget: state.repeatTarget,
    shouldAdvance: false,
    spokenPrompt: `Try again. ${input.target.learnerPrompt}`,
    outcome: "retry",
  };
}

export function resetConductorForActivity(input: {
  activityId: string;
  sessionId: string;
}): void {
  runtimeByActivity.delete(activityKey(input.sessionId, input.activityId));
}

function stateForActivity(sessionId: string, activityId: string): RuntimeState {
  const key = activityKey(sessionId, activityId);
  const existing = runtimeByActivity.get(key);

  if (existing) return existing;

  const created: RuntimeState = {
    phase: "idle",
    repeatTarget: 2,
    completedRepeats: 0,
    audio: {
      state: "idle",
      lastEventId: null,
      lastEventAt: null,
      lastError: null,
    },
    lastAttempt: null,
  };
  runtimeByActivity.set(key, created);
  return created;
}

function learnerTargetForWordPlan(
  wordPlan: WordPlan,
  progress: { completedRepeats: number; repeatTarget: number },
): PracticeLearnerTarget {
  const kind = targetKindForWordPlan(wordPlan);
  const display = wordPlan.displayWord;
  const expectedAttemptCue = expectedAttemptCueForWordPlan(wordPlan);

  return {
    kind,
    display,
    expectedAttemptCue,
    learnerPrompt: learnerPromptForWordPlan(wordPlan, expectedAttemptCue),
    repeatTarget: progress.repeatTarget,
    completedRepeats: progress.completedRepeats,
  };
}

function targetKindForWordPlan(wordPlan: WordPlan): PracticeLearnerTarget["kind"] {
  if (wordPlan.level === "letter_sound") return "phoneme";
  if (wordPlan.level === "vc") return "blend";
  return "word";
}

function expectedAttemptCueForWordPlan(wordPlan: WordPlan): string {
  if (wordPlan.level !== "letter_sound") return wordPlan.displayWord;

  const grapheme = wordPlan.graphemes[0];
  if (!grapheme) return wordPlan.displayWord;

  const cues: Record<string, string> = {
    AE: "ahh",
    B: "b",
    D: "d",
    F: "fff",
    H: "hhh",
    K: "k",
    M: "mmm",
    N: "nnn",
    P: "p",
    R: "rrr",
    S: "sss",
    T: "t",
  };

  return cues[grapheme.phonemeKey] ?? grapheme.displayLabel;
}

function learnerPromptForWordPlan(wordPlan: WordPlan, expectedAttemptCue: string): string {
  if (wordPlan.level !== "letter_sound") return `Try ${wordPlan.displayWord}.`;

  const grapheme = wordPlan.graphemes[0];
  if (!grapheme) return `Try ${expectedAttemptCue}.`;

  if (grapheme.soundType === "stop") return "Try that sound.";

  return `Try ${expectedAttemptCue}.`;
}

function appAudioStateForEvent(event: "started" | "completed" | "failed"): AppAudioState {
  if (event === "started") return "playing";
  if (event === "completed") return "completed";
  return "failed";
}

function activityKey(sessionId: string, activityId: string): string {
  return `${sessionId}:${activityId}`;
}

function normalizeAttemptText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
