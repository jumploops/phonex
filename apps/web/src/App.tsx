import { useEffect, useMemo, useState, type FormEvent } from "react";

import type { HealthResponse, PracticeSession, Profile } from "@phonex/shared/api";
import type { Activity, ActivityDebug, BlendStep, GraphemePlan } from "@phonex/shared/phonics";

import {
  advanceActivity,
  createDevProfile,
  createSession,
  getCurrentActivity,
  getHealth,
  getSession,
} from "./api.js";
import "./styles.css";

const SESSION_STORAGE_KEY = "phonex.currentSessionId";

type LoadState = "checking" | "ready" | "error";

function stepIndexForSliderValue(value: number, steps: BlendStep[]): number {
  if (steps.length <= 1) return 0;

  return Math.min(steps.length - 1, Math.floor(value / (100 / steps.length)));
}

function playPlaceholderTone(stepIndex: number): void {
  const audioWindow = window as Window &
    typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  const AudioContextClass = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;

  if (!AudioContextClass) return;

  const context = new AudioContextClass();
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.frequency.value = 360 + stepIndex * 90;
  oscillator.type = "sine";
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.2);
}

function activityPrompt(activity: Activity | null): string {
  if (!activity) return "Start a practice session.";
  if (activity.type === "letter_sound") return "Let's try this sound.";
  return "Let's blend this word.";
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [activityDebug, setActivityDebug] = useState<ActivityDebug | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("checking");
  const [isStarting, setIsStarting] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sliderValue, setSliderValue] = useState(0);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [practiceCue, setPracticeCue] = useState("No practice session yet.");

  useEffect(() => {
    let isMounted = true;

    async function loadInitialState() {
      try {
        const healthResponse = await getHealth();
        if (!isMounted) return;
        setHealth(healthResponse);

        const savedSessionId = window.localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedSessionId) {
          const sessionResponse = await getSession(savedSessionId);
          if (!isMounted) return;
          setSession(sessionResponse.session);

          const activityResponse = await getCurrentActivity(sessionResponse.session.id);
          if (!isMounted) return;
          setActivity(activityResponse.activity);
          setActivityDebug(activityResponse.debug);
          setPracticeCue(activityPrompt(activityResponse.activity));
        }

        setLoadState("ready");
      } catch (initialError) {
        if (!isMounted) return;
        setLoadState("error");
        setError(
          initialError instanceof Error
            ? initialError.message
            : "Could not reach the local server.",
        );
      }
    }

    void loadInitialState();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    setSliderValue(0);
    setCurrentStepIndex(0);
  }, [activity?.id]);

  const connectionLabel = useMemo(() => {
    if (loadState === "checking") return "Checking";
    if (health?.ok) return "Server ready";
    return "Needs setup";
  }, [health?.ok, loadState]);

  async function handleStartPractice() {
    setIsStarting(true);
    setError(null);

    try {
      const profileResponse = await createDevProfile();
      setProfile(profileResponse.profile);

      const sessionResponse = await createSession(profileResponse.profile.id);
      setSession(sessionResponse.session);
      window.localStorage.setItem(SESSION_STORAGE_KEY, sessionResponse.session.id);

      const activityResponse = await getCurrentActivity(sessionResponse.session.id);
      setActivity(activityResponse.activity);
      setActivityDebug(activityResponse.debug);
      setPracticeCue(activityPrompt(activityResponse.activity));
      setLoadState("ready");
    } catch (startError) {
      setLoadState("error");
      setError(startError instanceof Error ? startError.message : "Could not start practice.");
    } finally {
      setIsStarting(false);
    }
  }

  async function handleNextActivity() {
    if (!session) return;

    setIsAdvancing(true);
    setError(null);

    try {
      const activityResponse = await advanceActivity(session.id);
      setSession(activityResponse.session);
      setActivity(activityResponse.activity);
      setActivityDebug(activityResponse.debug);
      setPracticeCue(activityPrompt(activityResponse.activity));
    } catch (nextError) {
      setLoadState("error");
      setError(nextError instanceof Error ? nextError.message : "Could not advance activity.");
    } finally {
      setIsAdvancing(false);
    }
  }

  function handleSliderChange(value: number) {
    if (!activity) return;

    const nextStepIndex = stepIndexForSliderValue(value, activity.wordPlan.blendSteps);
    setSliderValue(value);

    if (nextStepIndex !== currentStepIndex) {
      setCurrentStepIndex(nextStepIndex);
      const nextStep = activity.wordPlan.blendSteps[nextStepIndex];
      setPracticeCue(nextStep ? `Listen: ${nextStep.label}` : activityPrompt(activity));
      playPlaceholderTone(nextStepIndex);
    }
  }

  function handleListen() {
    if (!activity) return;

    const step = activity.wordPlan.blendSteps[currentStepIndex];
    setPracticeCue(step ? `Listen: ${step.label}` : activityPrompt(activity));
    playPlaceholderTone(currentStepIndex);
  }

  function handleMyTurn() {
    if (!activity) return;
    setPracticeCue("Your turn.");
  }

  const activeStep = activity?.wordPlan.blendSteps[currentStepIndex] ?? null;
  const highlightedGraphemeIds = new Set(activeStep?.graphemeIds ?? []);

  return (
    <main className="app-shell">
      <section className="practice-surface" aria-labelledby="app-title">
        <header className="top-bar">
          <div>
            <p className="eyebrow">Adult local prototype</p>
            <h1 id="app-title">Phonex</h1>
          </div>
          <span className={`status-pill ${health?.ok ? "is-ready" : ""}`}>
            {connectionLabel}
          </span>
        </header>

        <div className="primary-action">
          <p className="prompt">{practiceCue}</p>
          {!session ? (
            <button
              className="start-button"
              type="button"
              disabled={loadState === "checking" || isStarting}
              onClick={handleStartPractice}
            >
              {isStarting ? "Starting..." : "Start practice"}
            </button>
          ) : null}
        </div>

        {error ? (
          <div className="notice is-error" role="alert">
            <strong>Setup needed</strong>
            <span>{error}</span>
          </div>
        ) : null}

        {session && activity ? (
          <>
            <PracticeActivity
              activity={activity}
              activeStep={activeStep}
              highlightedGraphemeIds={highlightedGraphemeIds}
              isAdvancing={isAdvancing}
              sliderValue={sliderValue}
              onListen={handleListen}
              onMyTurn={handleMyTurn}
              onNext={handleNextActivity}
              onSliderChange={handleSliderChange}
            />

            <DebugPanel
              activity={activity}
              debug={activityDebug}
              profileLabel={profile?.label ?? session.profileId}
              session={session}
            />
          </>
        ) : session ? (
          <section className="empty-state" aria-label="Current session loading">
            <span>Loading activity.</span>
          </section>
        ) : (
          <section className="empty-state" aria-label="No current session">
            <span>No practice session yet.</span>
          </section>
        )}
      </section>
    </main>
  );
}

function PracticeActivity(props: {
  activity: Activity;
  activeStep: BlendStep | null;
  highlightedGraphemeIds: Set<string>;
  isAdvancing: boolean;
  sliderValue: number;
  onListen: () => void;
  onMyTurn: () => void;
  onNext: () => void;
  onSliderChange: (value: number) => void;
}) {
  function handleRangeInput(event: FormEvent<HTMLInputElement>) {
    props.onSliderChange(Number(event.currentTarget.value));
  }

  return (
    <section className="activity-stage" aria-label="Practice activity">
      <div className="word-card" aria-label={`Current word ${props.activity.wordPlan.displayWord}`}>
        {props.activity.wordPlan.graphemes.map((grapheme) => (
          <Grapheme
            key={grapheme.id}
            grapheme={grapheme}
            isHighlighted={props.highlightedGraphemeIds.has(grapheme.id)}
          />
        ))}
      </div>

      <div className="blend-readout" aria-live="polite">
        {props.activeStep?.label ?? props.activity.wordPlan.displayWord}
      </div>

      <label className="slider-row">
        <span className="field-label">Blend</span>
        <input
          aria-label="Blend slider"
          max={100}
          min={0}
          type="range"
          value={props.sliderValue}
          onChange={handleRangeInput}
          onInput={handleRangeInput}
        />
      </label>

      <div className="control-row">
        <button type="button" onClick={props.onListen}>
          Listen
        </button>
        <button type="button" onClick={props.onMyTurn}>
          My turn
        </button>
        <button type="button" disabled={props.isAdvancing} onClick={props.onNext}>
          {props.isAdvancing ? "Next..." : "Next"}
        </button>
      </div>
    </section>
  );
}

function Grapheme(props: { grapheme: GraphemePlan; isHighlighted: boolean }) {
  return (
    <span className={`grapheme ${props.isHighlighted ? "is-highlighted" : ""}`}>
      {props.grapheme.displayLabel}
    </span>
  );
}

function DebugPanel(props: {
  activity: Activity;
  debug: ActivityDebug | null;
  profileLabel: string;
  session: PracticeSession;
}) {
  return (
    <details className="debug-panel">
      <summary>Debug</summary>
      <div className="debug-grid">
        <div>
          <span className="field-label">Session</span>
          <code>{props.session.id}</code>
        </div>
        <div>
          <span className="field-label">Status</span>
          <span>{props.session.status}</span>
        </div>
        <div>
          <span className="field-label">Mode</span>
          <span>{props.session.mode}</span>
        </div>
        <div>
          <span className="field-label">Profile</span>
          <span>{props.profileLabel}</span>
        </div>
        <div>
          <span className="field-label">Activity</span>
          <code>{props.activity.id}</code>
        </div>
        <div>
          <span className="field-label">Activity type</span>
          <span>{props.activity.type}</span>
        </div>
        <div>
          <span className="field-label">Phase</span>
          <span>{props.activity.phase}</span>
        </div>
        <div>
          <span className="field-label">Sequence</span>
          <span>
            {props.activity.sequenceIndex + 1}
            {props.debug ? ` / ${props.debug.sequenceLength}` : ""}
          </span>
        </div>
        <div>
          <span className="field-label">Required skills</span>
          <span>{props.activity.wordPlan.requiredSkills.join(", ")}</span>
        </div>
        <div>
          <span className="field-label">Introduced skills</span>
          <span>{props.activity.wordPlan.introducedSkills.join(", ")}</span>
        </div>
      </div>
      <pre>{JSON.stringify(props.activity.wordPlan, null, 2)}</pre>
    </details>
  );
}
