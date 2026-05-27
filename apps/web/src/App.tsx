import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type {
  AudioPrewarmDebug,
  HealthResponse,
  PracticeSession,
  Profile,
  SessionEvent,
  ToolEvent,
  UiPatch,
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
  createSessionEventSource,
  createDevProfile,
  createSession,
  getCurrentActivity,
  getHealth,
  getSession,
  getToolEvents,
  prewarmActivityAudio,
} from "./api.js";
import {
  startRealtimeSession,
  type RealtimeClientHandle,
  type RealtimeClientState,
} from "./realtimeClient.js";
import "./styles.css";

const SESSION_STORAGE_KEY = "phonex.currentSessionId";

type LoadState = "checking" | "ready" | "error";
type AudioLoadState = "idle" | "loading" | "ready" | "error";
type EventStreamState = "idle" | "connecting" | "connected" | "error";

function stepIndexForSliderValue(value: number, steps: BlendStep[]): number {
  if (steps.length <= 1) return 0;

  return Math.min(steps.length - 1, Math.floor(value / (100 / steps.length)));
}

function sliderValueForStepIndex(index: number, steps: BlendStep[]): number {
  if (steps.length <= 1) return 0;

  return Math.min(100, Math.ceil(index * (100 / steps.length)));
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
  const [voiceStatus, setVoiceStatus] = useState<RealtimeClientState>("idle");
  const [voiceCallId, setVoiceCallId] = useState<string | null>(null);
  const [voiceModel, setVoiceModel] = useState<string | null>(null);
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceStartedAt, setVoiceStartedAt] = useState<string | null>(null);
  const [voiceConnectedAt, setVoiceConnectedAt] = useState<string | null>(null);
  const [voiceClosedAt, setVoiceClosedAt] = useState<string | null>(null);
  const [voiceLastEventType, setVoiceLastEventType] = useState<string | null>(null);
  const [voiceEventCount, setVoiceEventCount] = useState(0);
  const [eventStreamStatus, setEventStreamStatus] = useState<EventStreamState>("idle");
  const [uiPatchCount, setUiPatchCount] = useState(0);
  const [lastUiPatchKind, setLastUiPatchKind] = useState<string | null>(null);
  const [toolEvents, setToolEvents] = useState<ToolEvent[]>([]);
  const [sliderValue, setSliderValue] = useState(0);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [practiceCue, setPracticeCue] = useState("No practice session yet.");
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activityRef = useRef<Activity | null>(null);
  const realtimeHandleRef = useRef<RealtimeClientHandle | null>(null);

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
    activityRef.current = activity;
  }, [activity]);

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
    if (!session) {
      setToolEvents([]);
      return;
    }

    let isMounted = true;
    const sessionId = session.id;

    async function loadToolEvents() {
      try {
        const response = await getToolEvents(sessionId);
        if (!isMounted) return;
        setToolEvents(response.events);
      } catch {
        if (!isMounted) return;
        setToolEvents([]);
      }
    }

    void loadToolEvents();

    return () => {
      isMounted = false;
    };
  }, [session?.id]);

  useEffect(() => {
    if (!session) {
      setEventStreamStatus("idle");
      setLastUiPatchKind(null);
      setUiPatchCount(0);
      return;
    }

    const sessionId = session.id;
    const eventSource = createSessionEventSource(sessionId);
    setEventStreamStatus("connecting");

    async function refreshToolEvents() {
      try {
        const response = await getToolEvents(sessionId);
        setToolEvents(response.events);
      } catch {
        // Keep the existing debug events if the refresh fails.
      }
    }

    function handleReady() {
      setEventStreamStatus("connected");
    }

    function handleUiPatch(event: Event) {
      const message = event as MessageEvent<string>;
      const payload = JSON.parse(message.data) as SessionEvent;
      const patch = payload.patch;
      if (patch.sessionId !== sessionId) return;

      setEventStreamStatus("connected");
      setUiPatchCount((count) => count + 1);
      setLastUiPatchKind(patch.kind);
      applyUiPatch(patch);
      void refreshToolEvents();
    }

    eventSource.addEventListener("ready", handleReady);
    eventSource.addEventListener("ui_patch", handleUiPatch);
    eventSource.onerror = () => {
      setEventStreamStatus("error");
    };

    return () => {
      eventSource.removeEventListener("ready", handleReady);
      eventSource.removeEventListener("ui_patch", handleUiPatch);
      eventSource.close();
    };
  }, [session?.id]);

  useEffect(() => {
    return () => {
      activeAudioRef.current?.pause();
      activeAudioRef.current = null;
      realtimeHandleRef.current?.close();
      realtimeHandleRef.current = null;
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

  async function handleStartVoice() {
    if (!session || realtimeHandleRef.current) return;

    setVoiceError(null);
    setVoiceStartedAt(new Date().toISOString());
    setVoiceClosedAt(null);
    setVoiceConnectedAt(null);
    setVoiceCallId(null);
    setVoiceModel(null);
    setVoiceName(null);
    setVoiceLastEventType(null);
    setVoiceEventCount(0);
    setVoiceMuted(false);

    try {
      realtimeHandleRef.current = await startRealtimeSession({
        sessionId: session.id,
        callbacks: {
          onCallReady: (call) => {
            setVoiceCallId(call.callId);
            setVoiceModel(call.model);
            setVoiceName(call.voice);
          },
          onError: (message) => {
            setVoiceError(message);
          },
          onEvent: (event) => {
            setVoiceLastEventType(event.type);
            setVoiceEventCount((count) => count + 1);
          },
          onStateChange: (state) => {
            setVoiceStatus(state);
            if (state === "connected") setVoiceConnectedAt(new Date().toISOString());
            if (state === "closed") {
              setVoiceClosedAt(new Date().toISOString());
              setVoiceMuted(false);
              realtimeHandleRef.current = null;
            }
            if (state === "error") {
              setVoiceMuted(false);
              realtimeHandleRef.current = null;
            }
          },
        },
      });
    } catch {
      setVoiceStatus("error");
    }
  }

  function handleToggleVoiceMute() {
    const handle = realtimeHandleRef.current;
    if (!handle) return;

    const nextMuted = !voiceMuted;
    handle.setMuted(nextMuted);
    setVoiceMuted(nextMuted);
  }

  function handleEndVoice() {
    realtimeHandleRef.current?.close();
    realtimeHandleRef.current = null;
    setVoiceMuted(false);
    setVoiceClosedAt(new Date().toISOString());
    setVoiceStatus("closed");
  }

  function applyUiPatch(patch: UiPatch) {
    if (patch.kind === "show_activity") {
      setActivity(patch.activity);
      setActivityDebug(patch.debug);
      setCurrentStepIndex(0);
      setSliderValue(0);
      if (patch.cue) setPracticeCue(patch.cue);
      return;
    }

    if (patch.kind === "set_phase") {
      setActivity((current) => {
        if (!current || current.id !== patch.activityId) return current;
        return {
          ...current,
          phase: patch.phase,
        };
      });
      if (patch.cue) setPracticeCue(patch.cue);
      return;
    }

    if (patch.kind === "highlight") {
      const current = activityRef.current;
      const stepIndex = stepIndexForPatch(current, patch.activityId, patch.stepId, patch.label);
      if (stepIndex !== null && current) {
        setCurrentStepIndex(stepIndex);
        setSliderValue(sliderValueForStepIndex(stepIndex, current.wordPlan.blendSteps));
      }
      if (patch.cue) setPracticeCue(patch.cue);
      return;
    }

    if (patch.kind === "play_audio_and_highlight") {
      const current = activityRef.current;
      const stepIndex =
        stepIndexForPatch(current, patch.activityId, patch.stepId, patch.label) ?? 0;

      setActivity((existing) => {
        if (!existing || existing.id !== patch.activityId) return existing;
        return {
          ...existing,
          audioAssets: mergeAudioAsset(existing.audioAssets, patch.asset),
        };
      });
      setCurrentStepIndex(stepIndex);
      if (current) {
        setSliderValue(sliderValueForStepIndex(stepIndex, current.wordPlan.blendSteps));
      }
      setPracticeCue(patch.cue ?? `Listen: ${patch.label}`);
      playAudioAsset(patch.asset, stepIndex);
      return;
    }

    if (patch.kind === "show_choices") {
      if (patch.cue) setPracticeCue(patch.cue);
      return;
    }

    if (patch.kind === "debug_event") {
      return;
    }

    if (patch.kind === "session_ended") {
      setSession(patch.session);
      setPracticeCue(patch.cue ?? "Practice session ended.");
    }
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

    playAudioAsset(asset, stepIndex);
  }

  function playAudioAsset(asset: AudioAssetRef, stepIndex: number) {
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

            <VoiceControls
              canStart={Boolean(session)}
              isMuted={voiceMuted}
              status={voiceStatus}
              onEnd={handleEndVoice}
              onStart={handleStartVoice}
              onToggleMute={handleToggleVoiceMute}
            />

            <DebugPanel
              activity={activity}
              audioDebug={audioDebug}
              audioError={audioError}
              audioStatus={audioStatus}
              debug={activityDebug}
              eventStreamStatus={eventStreamStatus}
              lastUiPatchKind={lastUiPatchKind}
              profileLabel={profile?.label ?? session.profileId}
              session={session}
              toolEvents={toolEvents}
              uiPatchCount={uiPatchCount}
              voiceCallId={voiceCallId}
              voiceClosedAt={voiceClosedAt}
              voiceConnectedAt={voiceConnectedAt}
              voiceError={voiceError}
              voiceEventCount={voiceEventCount}
              voiceLastEventType={voiceLastEventType}
              voiceModel={voiceModel}
              voiceName={voiceName}
              voiceStartedAt={voiceStartedAt}
              voiceStatus={voiceStatus}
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

function mergeAudioAsset(
  audioAssets: AudioAssetRef[],
  asset: AudioAssetRef,
): AudioAssetRef[] {
  if (audioAssets.some((candidate) => candidate.id === asset.id)) return audioAssets;
  return [...audioAssets, asset];
}

function stepIndexForPatch(
  activity: Activity | null,
  activityId: string,
  stepId: string | null,
  label: string | null,
): number | null {
  if (!activity || activity.id !== activityId) return null;

  const index = activity.wordPlan.blendSteps.findIndex((step) => {
    if (stepId) return step.id === stepId;
    return label ? step.label === label : false;
  });

  return index >= 0 ? index : null;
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

function VoiceControls(props: {
  canStart: boolean;
  isMuted: boolean;
  status: RealtimeClientState;
  onEnd: () => void;
  onStart: () => void;
  onToggleMute: () => void;
}) {
  const isConnecting =
    props.status === "requesting_microphone" || props.status === "connecting";
  const isLive = props.status === "connected" || props.status === "muted";

  return (
    <section className="voice-panel" aria-label="Voice tutor">
      <div>
        <span className="field-label">Voice</span>
        <strong>{voiceStatusLabel(props.status)}</strong>
      </div>
      <div className="voice-controls">
        <button
          type="button"
          disabled={!props.canStart || isConnecting || isLive}
          onClick={props.onStart}
        >
          {isConnecting ? "Starting..." : "Start voice"}
        </button>
        <button type="button" disabled={!isLive} onClick={props.onToggleMute}>
          {props.isMuted ? "Unmute" : "Mute"}
        </button>
        <button type="button" disabled={!isLive && !isConnecting} onClick={props.onEnd}>
          End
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
  audioDebug: AudioPrewarmDebug | null;
  audioError: string | null;
  audioStatus: AudioLoadState;
  debug: ActivityDebug | null;
  eventStreamStatus: EventStreamState;
  lastUiPatchKind: string | null;
  profileLabel: string;
  session: PracticeSession;
  toolEvents: ToolEvent[];
  uiPatchCount: number;
  voiceCallId: string | null;
  voiceClosedAt: string | null;
  voiceConnectedAt: string | null;
  voiceError: string | null;
  voiceEventCount: number;
  voiceLastEventType: string | null;
  voiceModel: string | null;
  voiceName: string | null;
  voiceStartedAt: string | null;
  voiceStatus: RealtimeClientState;
}) {
  const latestToolEvent = props.toolEvents[0] ?? null;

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
        <div>
          <span className="field-label">Voice status</span>
          <span>{voiceStatusLabel(props.voiceStatus)}</span>
        </div>
        <div>
          <span className="field-label">Realtime call</span>
          <code>{props.voiceCallId ?? "none"}</code>
        </div>
        <div>
          <span className="field-label">Realtime model</span>
          <span>{props.voiceModel ?? "none"}</span>
        </div>
        <div>
          <span className="field-label">Realtime voice</span>
          <span>{props.voiceName ?? "none"}</span>
        </div>
        <div>
          <span className="field-label">Realtime events</span>
          <span>
            {props.voiceEventCount}
            {props.voiceLastEventType ? `, last ${props.voiceLastEventType}` : ""}
          </span>
        </div>
        <div>
          <span className="field-label">UI patch stream</span>
          <span>{eventStreamStatusLabel(props.eventStreamStatus)}</span>
        </div>
        <div>
          <span className="field-label">UI patches</span>
          <span>
            {props.uiPatchCount}
            {props.lastUiPatchKind ? `, last ${props.lastUiPatchKind}` : ""}
          </span>
        </div>
        <div>
          <span className="field-label">Tool events</span>
          <span>{props.toolEvents.length}</span>
        </div>
        {latestToolEvent ? (
          <div>
            <span className="field-label">Latest tool</span>
            <span>
              {latestToolEvent.toolName} · {latestToolEvent.status}
            </span>
          </div>
        ) : null}
        {props.voiceStartedAt ? (
          <div>
            <span className="field-label">Voice started</span>
            <span>{props.voiceStartedAt}</span>
          </div>
        ) : null}
        {props.voiceConnectedAt ? (
          <div>
            <span className="field-label">Voice connected</span>
            <span>{props.voiceConnectedAt}</span>
          </div>
        ) : null}
        {props.voiceClosedAt ? (
          <div>
            <span className="field-label">Voice closed</span>
            <span>{props.voiceClosedAt}</span>
          </div>
        ) : null}
        {props.voiceError ? (
          <div>
            <span className="field-label">Voice error</span>
            <span>{props.voiceError}</span>
          </div>
        ) : null}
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
      {props.toolEvents.length > 0 ? (
        <div className="tool-event-list">
          {props.toolEvents.slice(0, 5).map((event) => (
            <div className="tool-event-row" key={event.id}>
              <div>
                <span className="field-label">{event.toolName}</span>
                <span>
                  {event.status}
                  {event.providerCallId ? ` · ${event.providerCallId}` : ""}
                </span>
              </div>
              {event.errorMessage ? <span>{event.errorMessage}</span> : null}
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

function voiceStatusLabel(status: RealtimeClientState): string {
  if (status === "requesting_microphone") return "Mic";
  if (status === "connecting") return "Connecting";
  if (status === "connected") return "Connected";
  if (status === "muted") return "Muted";
  if (status === "closed") return "Closed";
  if (status === "error") return "Error";
  return "Idle";
}

function eventStreamStatusLabel(status: EventStreamState): string {
  if (status === "connecting") return "Connecting";
  if (status === "connected") return "Connected";
  if (status === "error") return "Disconnected";
  return "Idle";
}
