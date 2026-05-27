import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type {
  AudioPrewarmDebug,
  HealthResponse,
  PracticeSession,
  Profile,
} from "@phonex/shared/api";
import type {
  Activity,
  ActivityDebug,
  AudioAssetRef,
  BlendStep,
  GraphemePlan,
} from "@phonex/shared/phonics";

import {
  advanceActivity,
  createDevProfile,
  createSession,
  getCurrentActivity,
  getHealth,
  getSession,
  prewarmActivityAudio,
} from "./api.js";
import "./styles.css";

const SESSION_STORAGE_KEY = "phonex.currentSessionId";

type LoadState = "checking" | "ready" | "error";
type AudioLoadState = "idle" | "loading" | "ready" | "error";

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
  const [audioStatus, setAudioStatus] = useState<AudioLoadState>("idle");
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioDebug, setAudioDebug] = useState<AudioPrewarmDebug | null>(null);
  const [sliderValue, setSliderValue] = useState(0);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [practiceCue, setPracticeCue] = useState("No practice session yet.");
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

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
    setAudioDebug(null);
    setAudioError(null);
  }, [activity?.id]);

  useEffect(() => {
    if (!activity) {
      setAudioStatus("idle");
      return;
    }

    const activityId = activity.id;
    let isMounted = true;

    async function prewarmCurrentActivity() {
      setAudioStatus("loading");
      setAudioError(null);

      try {
        const response = await prewarmActivityAudio(activityId);
        if (!isMounted) return;

        setActivity((current) => {
          if (!current || current.id !== activityId) return current;
          return {
            ...current,
            audioAssets: response.assets,
          };
        });
        setAudioDebug(response.debug);
        setAudioStatus("ready");
      } catch (prewarmError) {
        if (!isMounted) return;
        setAudioStatus("error");
        setAudioError(
          prewarmError instanceof Error
            ? prewarmError.message
            : "Could not prewarm audio.",
        );
      }
    }

    void prewarmCurrentActivity();

    return () => {
      isMounted = false;
    };
  }, [activity?.id]);

  useEffect(() => {
    return () => {
      activeAudioRef.current?.pause();
      activeAudioRef.current = null;
    };
  }, []);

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
      playStepAudio(nextStep, nextStepIndex);
    }
  }

  function handleListen() {
    if (!activity) return;

    const step = activity.wordPlan.blendSteps[currentStepIndex];
    setPracticeCue(step ? `Listen: ${step.label}` : activityPrompt(activity));
    playStepAudio(step, currentStepIndex);
  }

  function handleMyTurn() {
    if (!activity) return;
    setPracticeCue("Your turn.");
  }

  const activeStep = activity?.wordPlan.blendSteps[currentStepIndex] ?? null;
  const highlightedGraphemeIds = new Set(activeStep?.graphemeIds ?? []);

  function playStepAudio(step: BlendStep | undefined, stepIndex: number) {
    if (!activity || !step) return;

    const asset = audioAssetForStep(activity.audioAssets, step.id);
    if (!asset) {
      playPlaceholderTone(stepIndex);
      return;
    }

    activeAudioRef.current?.pause();
    const audio = new Audio(asset.url);
    activeAudioRef.current = audio;

    audio.play().catch((playError: unknown) => {
      setAudioError(
        playError instanceof Error ? playError.message : "Could not play cached audio.",
      );
      playPlaceholderTone(stepIndex);
    });
  }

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
              audioStatus={audioStatus}
              isAdvancing={isAdvancing}
              sliderValue={sliderValue}
              onListen={handleListen}
              onMyTurn={handleMyTurn}
              onNext={handleNextActivity}
              onSliderChange={handleSliderChange}
            />

            <DebugPanel
              activity={activity}
              audioDebug={audioDebug}
              audioError={audioError}
              audioStatus={audioStatus}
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

function audioAssetForStep(
  audioAssets: AudioAssetRef[],
  stepId: string,
): AudioAssetRef | undefined {
  return audioAssets.find((asset) => asset.stepId === stepId);
}

function PracticeActivity(props: {
  activity: Activity;
  activeStep: BlendStep | null;
  highlightedGraphemeIds: Set<string>;
  audioStatus: AudioLoadState;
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

      <p className="audio-disclosure">
        AI-generated audio clips are cached locally. {audioStatusLabel(props.audioStatus)}
      </p>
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
  audioDebug: AudioPrewarmDebug | null;
  audioError: string | null;
  audioStatus: AudioLoadState;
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
          <span className="field-label">Audio cache</span>
          <span>{audioStatusLabel(props.audioStatus)}</span>
        </div>
        <div>
          <span className="field-label">Audio clips</span>
          <span>
            {props.activity.audioAssets.length} / {props.activity.wordPlan.blendSteps.length}
          </span>
        </div>
        {props.audioDebug ? (
          <div>
            <span className="field-label">Cache result</span>
            <span>
              {props.audioDebug.cacheHits} hits, {props.audioDebug.generated} generated,{" "}
              {props.audioDebug.regenerated} regenerated
            </span>
          </div>
        ) : null}
        {props.audioError ? (
          <div>
            <span className="field-label">Audio error</span>
            <span>{props.audioError}</span>
          </div>
        ) : null}
        <div>
          <span className="field-label">Required skills</span>
          <span>{props.activity.wordPlan.requiredSkills.join(", ")}</span>
        </div>
        <div>
          <span className="field-label">Introduced skills</span>
          <span>{props.activity.wordPlan.introducedSkills.join(", ")}</span>
        </div>
      </div>
      {props.activity.audioAssets.length > 0 ? (
        <div className="audio-asset-list">
          {props.activity.audioAssets.map((asset) => (
            <div className="audio-asset-row" key={asset.id}>
              <div>
                <span className="field-label">{asset.kind}</span>
                <span>
                  {asset.label} · {asset.voice}
                </span>
              </div>
              <audio controls src={asset.url} />
            </div>
          ))}
        </div>
      ) : null}
      <pre>{JSON.stringify(props.activity.wordPlan, null, 2)}</pre>
    </details>
  );
}

function audioStatusLabel(status: AudioLoadState): string {
  if (status === "loading") return "Prewarming";
  if (status === "ready") return "Cached";
  if (status === "error") return "Needs TTS";
  return "Idle";
}
