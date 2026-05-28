import { type RefObject, useEffect, useMemo, useRef, useState } from "react";

import type {
  AudioPrewarmDebug,
  HealthResponse,
  PracticeTurnState,
  PracticeSession,
  Profile,
  SessionAppAudioEventRequest,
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
  previousActivity,
  reportAppAudioEvent,
} from "./api.js";
import {
  startRealtimeSession,
  type MicActivitySummary,
  type RealtimeClientHandle,
  type RealtimeEventSummary,
  type RealtimeClientState,
} from "./realtimeClient.js";
import "./styles.css";

const SESSION_STORAGE_KEY = "phonex.currentSessionId";

type LoadState = "checking" | "ready" | "error";
type AudioLoadState = "idle" | "loading" | "ready" | "error";
type EventStreamState = "idle" | "connecting" | "connected" | "error";
type DiagnosticCopyState = "idle" | "copied" | "selected" | "error";

type RealtimeDiagnosticEvent = RealtimeEventSummary & {
  activityId: string | null;
  stepLabel: string | null;
  turnState: PracticeTurnState;
  word: string | null;
};

type TurnStateDiagnosticEvent = {
  activityId: string | null;
  at: string;
  cue: string | null;
  source: string;
  state: PracticeTurnState;
  stepLabel: string | null;
  word: string | null;
};

type UiPatchDiagnosticEvent = {
  activityId: string | null;
  at: string;
  cue: string | null;
  kind: UiPatch["kind"];
  label: string | null;
  stateRevision: number | null;
  stepCount: number | null;
  turnState: PracticeTurnState;
  word: string | null;
};

type ConductorDiagnosticEvent = {
  activityId: string | null;
  at: string;
  message: string;
  severity: "info" | "warning" | "error";
  stateRevision: number | null;
  turnState: PracticeTurnState;
  word: string | null;
};

type VoiceStartReadiness = {
  canStart: boolean;
  checks: {
    activityReady: boolean;
    audioReady: boolean;
    eventStreamConnected: boolean;
    noAudioError: boolean;
    notAdvancing: boolean;
    notStartingPractice: boolean;
    sessionReady: boolean;
  };
  reason: string;
};

const DIAGNOSTIC_EVENT_LIMIT = 40;
const CONDUCTOR_DIAGNOSTIC_EVENT_LIMIT = 100;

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

function delay(ms: number): Promise<void> {
  return new Promise((resolveDelay) => {
    window.setTimeout(resolveDelay, ms);
  });
}

function voiceStartReadinessFor(input: {
  activity: Activity | null;
  audioError: string | null;
  audioStatus: AudioLoadState;
  eventStreamStatus: EventStreamState;
  isAdvancing: boolean;
  isStarting: boolean;
  session: PracticeSession | null;
}): VoiceStartReadiness {
  const checks = {
    activityReady: Boolean(input.activity),
    audioReady: input.audioStatus === "ready",
    eventStreamConnected: input.eventStreamStatus === "connected",
    noAudioError: !input.audioError,
    notAdvancing: !input.isAdvancing,
    notStartingPractice: !input.isStarting,
    sessionReady: Boolean(input.session),
  };
  const failed = Object.entries(checks).find(([, value]) => !value)?.[0] ?? null;

  return {
    canStart: failed === null,
    checks,
    reason: failed ? voiceReadinessReason(failed) : "Ready to start",
  };
}

function voiceReadinessReason(check: string): string {
  if (check === "sessionReady") return "Start a practice session first";
  if (check === "activityReady") return "Loading activity";
  if (check === "audioReady") return "Prewarming practice sounds";
  if (check === "eventStreamConnected") return "Connecting practice events";
  if (check === "noAudioError") return "Audio cache needs attention";
  if (check === "notAdvancing") return "Changing activity";
  if (check === "notStartingPractice") return "Starting practice";
  return "Not ready";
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
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [activeGraphemeIds, setActiveGraphemeIds] = useState<string[]>([]);
  const [showDebugLabels, setShowDebugLabels] = useState(false);
  const [turnState, setTurnState] = useState<PracticeTurnState>("idle");
  const [turnStateSource, setTurnStateSource] = useState("app_init");
  const [realtimeEventLog, setRealtimeEventLog] = useState<RealtimeDiagnosticEvent[]>([]);
  const [turnStateLog, setTurnStateLog] = useState<TurnStateDiagnosticEvent[]>([]);
  const [uiPatchLog, setUiPatchLog] = useState<UiPatchDiagnosticEvent[]>([]);
  const [conductorLog, setConductorLog] = useState<ConductorDiagnosticEvent[]>([]);
  const [micActivity, setMicActivity] = useState<MicActivitySummary | null>(null);
  const [micActivityLog, setMicActivityLog] = useState<MicActivitySummary[]>([]);
  const [diagnosticCopyState, setDiagnosticCopyState] =
    useState<DiagnosticCopyState>("idle");
  const [practiceCue, setPracticeCue] = useState("No practice session yet.");
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activityRef = useRef<Activity | null>(null);
  const currentStepIndexRef = useRef(0);
  const diagnosticTextRef = useRef<HTMLTextAreaElement | null>(null);
  const playbackTokenRef = useRef(0);
  const voiceFlowActiveRef = useRef(false);
  const realtimeHandleRef = useRef<RealtimeClientHandle | null>(null);
  const sessionRef = useRef<PracticeSession | null>(null);
  const turnStateRef = useRef<PracticeTurnState>("idle");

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
          setSession(activityResponse.session);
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
    setCurrentStepIndex(0);
    setActiveGraphemeIds([]);
    setAudioDebug(null);
    setAudioError(null);
    setPracticeTurnState(
      activity ? activityIdleTurnState() : "idle",
      "activity_loaded",
      undefined,
      practiceDiagnosticContextFromActivity(activity, 0),
    );
  }, [activity?.id]);

  useEffect(() => {
    activityRef.current = activity;
  }, [activity]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    turnStateRef.current = turnState;
  }, [turnState]);

  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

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
      voiceFlowActiveRef.current = false;
      realtimeHandleRef.current?.close();
      realtimeHandleRef.current = null;
    };
  }, []);

  const connectionLabel = useMemo(() => {
    if (loadState === "checking") return "Checking";
    if (health?.ok) return "Server ready";
    return "Needs setup";
  }, [health?.ok, loadState]);
  const voiceStartReadiness = useMemo(
    () =>
      voiceStartReadinessFor({
        activity,
        audioError,
        audioStatus,
        eventStreamStatus,
        isAdvancing,
        isStarting,
        session,
      }),
    [activity, audioError, audioStatus, eventStreamStatus, isAdvancing, isStarting, session],
  );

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
      setSession(activityResponse.session);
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
      setPracticeTurnState(activityIdleTurnState(), "next_activity");
    } catch (nextError) {
      setLoadState("error");
      setError(nextError instanceof Error ? nextError.message : "Could not advance activity.");
    } finally {
      setIsAdvancing(false);
    }
  }

  async function handlePreviousActivity() {
    if (!session) return;

    setIsAdvancing(true);
    setError(null);

    try {
      const activityResponse = await previousActivity(session.id);
      setSession(activityResponse.session);
      setActivity(activityResponse.activity);
      setActivityDebug(activityResponse.debug);
      setPracticeCue(activityPrompt(activityResponse.activity));
      setPracticeTurnState(activityIdleTurnState(), "previous_activity");
    } catch (previousError) {
      setLoadState("error");
      setError(
        previousError instanceof Error
          ? previousError.message
          : "Could not move to the previous activity.",
      );
    } finally {
      setIsAdvancing(false);
    }
  }

  function handleStepTap(step: BlendStep, stepIndex: number) {
    setCurrentStepIndex(stepIndex);
    setActiveGraphemeIds(step.graphemeIds);
    setPracticeCue(`Listen: ${step.label}`);
    void playStepAudio(step, stepIndex, "step_tap");
  }

  function handleGraphemeTap(grapheme: GraphemePlan) {
    if (!activity) return;

    const fallbackStepIndex = stepIndexForGrapheme(activity, grapheme.id) ?? currentStepIndex;
    const asset = audioAssetForTarget(activity.audioAssets, grapheme.id);
    setActiveGraphemeIds([grapheme.id]);
    setPracticeCue(`Listen: ${grapheme.displayLabel}`);

    if (!asset) {
      void playFallbackAudio(fallbackStepIndex, "grapheme_tap");
      return;
    }

    void playAudioAsset(asset, {
      cue: `Listen: ${grapheme.displayLabel}`,
      fallbackStepIndex,
      graphemeIds: [grapheme.id],
      label: grapheme.displayLabel,
      source: "grapheme_tap",
    });
  }

  function handleListen() {
    if (!activity) return;

    const step = activity.wordPlan.blendSteps[currentStepIndex];
    setPracticeCue(step ? `Listen: ${step.label}` : activityPrompt(activity));
    void playStepAudio(step, currentStepIndex, "listen_control");
  }

  function handleMyTurn() {
    if (!activity) return;
    setPracticeCue("Your turn.");
    setPracticeTurnState("listening_for_attempt", "manual_my_turn");
  }

  async function handleStartVoice() {
    if (!session || realtimeHandleRef.current) return;
    if (!voiceStartReadiness.canStart) {
      const context = practiceContextForDiagnostics();
      setVoiceError(`Voice is not ready: ${voiceStartReadiness.reason}.`);
      setConductorLog((events) =>
        prependDiagnosticEvent(
          events,
          {
            activityId: context.activityId,
            at: new Date().toISOString(),
            message: `Voice start blocked: ${voiceStartReadiness.reason}.`,
            severity: "warning",
            stateRevision: session.stateRevision,
            turnState: turnStateRef.current,
            word: context.word,
          },
          CONDUCTOR_DIAGNOSTIC_EVENT_LIMIT,
        ),
      );
      return;
    }

    setVoiceError(null);
    voiceFlowActiveRef.current = true;
    setVoiceStartedAt(new Date().toISOString());
    setVoiceClosedAt(null);
    setVoiceConnectedAt(null);
    setVoiceCallId(null);
    setVoiceModel(null);
    setVoiceName(null);
    setVoiceLastEventType(null);
    setVoiceEventCount(0);
    setVoiceMuted(false);
    setRealtimeEventLog([]);
    setConductorLog([]);
    setMicActivity(null);
    setMicActivityLog([]);
    setDiagnosticCopyState("idle");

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
          onMicActivity: (activitySummary) => {
            setMicActivity(activitySummary);
            setMicActivityLog((events) =>
              prependDiagnosticEvent(events, activitySummary),
            );
          },
          onEvent: (event) => {
            setVoiceLastEventType(event.type);
            setVoiceEventCount((count) => count + 1);
            setRealtimeEventLog((events) =>
              prependDiagnosticEvent(events, {
                ...event,
                ...practiceContextForDiagnostics(),
                turnState: turnStateRef.current,
              }),
            );
            const nextTurnState = practiceTurnStateFromRealtimeEvent(event.type);
            if (nextTurnState) {
              setPracticeTurnState(nextTurnState, `realtime:${event.type}`);
            }
          },
          onStateChange: (state) => {
            setVoiceStatus(state);
            if (state === "connected") setVoiceConnectedAt(new Date().toISOString());
            if (state === "closed") {
              voiceFlowActiveRef.current = false;
              setVoiceClosedAt(new Date().toISOString());
              setVoiceMuted(false);
              realtimeHandleRef.current = null;
            }
            if (state === "error") {
              voiceFlowActiveRef.current = false;
              setVoiceMuted(false);
              realtimeHandleRef.current = null;
            }
          },
        },
      });
    } catch {
      voiceFlowActiveRef.current = false;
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
    voiceFlowActiveRef.current = false;
    realtimeHandleRef.current?.close();
    realtimeHandleRef.current = null;
    setVoiceMuted(false);
    setVoiceClosedAt(new Date().toISOString());
    setVoiceStatus("closed");
  }

  function updateSessionRevisionFromPatch(patch: UiPatch): void {
    if (!("stateRevision" in patch) || typeof patch.stateRevision !== "number") return;

    const stateRevision = patch.stateRevision;
    setSession((current) => {
      if (!current || current.id !== patch.sessionId) return current;
      if (current.stateRevision === stateRevision) return current;

      return {
        ...current,
        stateRevision,
      };
    });
  }

  function applyUiPatch(patch: UiPatch) {
    recordUiPatchDiagnostic(patch);
    updateSessionRevisionFromPatch(patch);

    if (patch.kind === "show_activity") {
      const diagnosticContext = practiceDiagnosticContextFromActivity(patch.activity, 0);
      setActivity(patch.activity);
      setActivityDebug(patch.debug);
      setCurrentStepIndex(0);
      setActiveGraphemeIds([]);
      if (patch.cue) setPracticeCue(patch.cue);
      setPracticeTurnState(
        activityIdleTurnState(),
        "ui_patch:show_activity",
        undefined,
        diagnosticContext,
      );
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
      }
      setActiveGraphemeIds(patch.graphemeIds);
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
      setActiveGraphemeIds(patch.graphemeIds);
      setPracticeCue(patch.cue ?? `Listen: ${patch.label}`);
      void playAudioAsset(patch.asset, {
        cue: patch.cue ?? `Listen: ${patch.label}`,
        fallbackStepIndex: stepIndex,
        graphemeIds: patch.graphemeIds,
        label: patch.label,
        nextTurnState: "processing",
        source: "ui_patch:play_audio_and_highlight",
        stateRevision: patch.stateRevision,
      });
      return;
    }

    if (patch.kind === "play_blend_sequence") {
      setActivity((existing) => {
        if (!existing || existing.id !== patch.activityId) return existing;
        return {
          ...existing,
          audioAssets: patch.steps.reduce(
            (assets, step) => mergeAudioAsset(assets, step.asset),
            existing.audioAssets,
          ),
        };
      });
      setPracticeCue(patch.cue ?? "Watch and listen.");
      void playAudioSequence(patch);
      return;
    }

    if (patch.kind === "set_turn_state") {
      setPracticeTurnState(patch.state, patch.source, patch.cue);
      return;
    }

    if (patch.kind === "show_choices") {
      if (patch.cue) setPracticeCue(patch.cue);
      return;
    }

    if (patch.kind === "debug_event") {
      recordConductorDiagnostic(patch);
      return;
    }

    if (patch.kind === "session_ended") {
      setSession(patch.session);
      setPracticeCue(patch.cue ?? "Practice session ended.");
    }
  }

  const activeStep = activity?.wordPlan.blendSteps[currentStepIndex] ?? null;
  const highlightedGraphemeIds = new Set(
    activeGraphemeIds.length > 0 ? activeGraphemeIds : activeStep?.graphemeIds ?? [],
  );
  const canGoPrevious = activityDebug?.navigation?.canGoPrevious ?? Boolean(activity?.sequenceIndex);
  const diagnosticPayload = useMemo(
    () => ({
      generatedAt: new Date().toISOString(),
      session: session
        ? {
            id: session.id,
            mode: session.mode,
            realtimeCallId: session.realtimeCallId,
            stateRevision: session.stateRevision,
            status: session.status,
          }
        : null,
      activity: activity
        ? {
            id: activity.id,
            phase: activity.phase,
            sequenceIndex: activity.sequenceIndex,
            status: activity.status,
            type: activity.type,
            word: activity.wordPlan.displayWord,
          }
        : null,
      activeStep: activeStep
        ? {
            graphemeIds: activeStep.graphemeIds,
            id: activeStep.id,
            label: activeStep.label,
          }
        : null,
      audio: {
        assetTargets: activity
          ? activity.audioAssets.map((asset) => ({
              id: asset.id,
              inputText: asset.inputText,
              kind: asset.kind,
              label: asset.label,
              stepId: asset.stepId,
            }))
          : [],
        status: audioStatus,
        error: audioError,
      },
      cue: practiceCue,
      debug: activityDebug,
      eventStream: {
        lastUiPatchKind,
        status: eventStreamStatus,
        uiPatchCount,
      },
      mic: micActivity,
      realtime: {
        callId: voiceCallId,
        connectedAt: voiceConnectedAt,
        error: voiceError,
        eventCount: voiceEventCount,
        lastEventType: voiceLastEventType,
        model: voiceModel,
        muted: voiceMuted,
        startReadiness: voiceStartReadiness,
        status: voiceStatus,
        voice: voiceName,
      },
      recent: {
        micActivity: micActivityLog.slice(0, 12),
        realtimeEvents: realtimeEventLog.slice(0, 20),
        toolEvents: toolEvents.slice(0, 10).map((event) => ({
          arguments: summarizeToolArguments(event.argumentsJson),
          completedAt: event.completedAt,
          errorMessage: event.errorMessage,
          id: event.id,
          providerCallId: event.providerCallId,
          result: summarizeToolResult(event.resultJson),
          status: event.status,
          toolName: event.toolName,
        })),
        conductor: conductorLog.slice(0, CONDUCTOR_DIAGNOSTIC_EVENT_LIMIT),
        turnStates: turnStateLog.slice(0, 20),
        uiPatches: uiPatchLog.slice(0, 20),
      },
      turnState: {
        source: turnStateSource,
        state: turnState,
      },
    }),
    [
      activeStep,
      activity,
      activityDebug,
      audioError,
      audioStatus,
      conductorLog,
      eventStreamStatus,
      lastUiPatchKind,
      micActivity,
      micActivityLog,
      practiceCue,
      realtimeEventLog,
      session,
      toolEvents,
      turnState,
      turnStateLog,
      turnStateSource,
      uiPatchCount,
      uiPatchLog,
      voiceCallId,
      voiceConnectedAt,
      voiceError,
      voiceEventCount,
      voiceLastEventType,
      voiceModel,
      voiceMuted,
      voiceName,
      voiceStartReadiness,
      voiceStatus,
    ],
  );
  const diagnosticText = useMemo(
    () => JSON.stringify(diagnosticPayload, null, 2),
    [diagnosticPayload],
  );

  async function handleCopyDiagnostics() {
    try {
      if (window.navigator.clipboard?.writeText) {
        await window.navigator.clipboard.writeText(diagnosticText);
        setDiagnosticCopyState("copied");
        return;
      }
    } catch {
      // Fall back to selecting the payload so it is still easy to copy in
      // browsers or embedded test surfaces without clipboard permission.
    }

    const diagnosticTextElement = diagnosticTextRef.current;
    diagnosticTextElement?.focus();
    diagnosticTextElement?.select();

    try {
      if (document.execCommand("copy")) {
        setDiagnosticCopyState("copied");
        return;
      }
    } catch {
      // Keep the selected text in place for manual copy.
    }

    setDiagnosticCopyState(diagnosticTextElement ? "selected" : "error");
  }

  function practiceContextForDiagnostics() {
    return practiceDiagnosticContextFromActivity(
      activityRef.current,
      currentStepIndexRef.current,
    );
  }

  function activityIdleTurnState(): PracticeTurnState {
    return voiceFlowActiveRef.current ? "processing" : "waiting_for_tap";
  }

  function recordUiPatchDiagnostic(patch: UiPatch): void {
    const context = practiceContextForDiagnostics();
    setUiPatchLog((events) =>
      prependDiagnosticEvent(events, {
        at: new Date().toISOString(),
        cue: "cue" in patch ? patch.cue ?? null : null,
        kind: patch.kind,
        label: patchLabelForDiagnostics(patch),
        stateRevision: "stateRevision" in patch ? patch.stateRevision ?? null : null,
        stepCount: patch.kind === "play_blend_sequence" ? patch.steps.length : null,
        turnState: turnStateRef.current,
        activityId: patchActivityIdForDiagnostics(patch) ?? context.activityId,
        word: patch.kind === "show_activity" ? patch.activity.wordPlan.displayWord : context.word,
      }),
    );
  }

  function recordConductorDiagnostic(patch: Extract<UiPatch, { kind: "debug_event" }>): void {
    const context = practiceContextForDiagnostics();
    setConductorLog((events) =>
      prependDiagnosticEvent(
        events,
        {
          activityId: context.activityId,
          at: new Date().toISOString(),
          message: patch.message,
          severity: patch.severity,
          stateRevision: patch.stateRevision ?? null,
          turnState: turnStateRef.current,
          word: context.word,
        },
        CONDUCTOR_DIAGNOSTIC_EVENT_LIMIT,
      ),
    );
  }

  function shouldReportAppAudioSource(source: string): boolean {
    return source.startsWith("ui_patch:");
  }

  function reportAppAudioLifecycle(input: {
    activityId: string;
    error?: string | undefined;
    event: SessionAppAudioEventRequest["event"];
    label?: string | undefined;
    sequenceId: string;
    source: string;
    stateRevision?: number | undefined;
  }): void {
    const currentSession = sessionRef.current;
    if (!currentSession || !input.activityId || !shouldReportAppAudioSource(input.source)) return;

    const event: SessionAppAudioEventRequest = {
      activityId: input.activityId,
      event: input.event,
      sequenceId: input.sequenceId,
      source: input.source,
    };
    if (typeof input.stateRevision === "number") event.stateRevision = input.stateRevision;
    if (input.label) event.label = input.label;
    if (input.error) event.error = input.error;

    void reportAppAudioEvent(currentSession.id, event).catch((reportError: unknown) => {
      setConductorLog((events) =>
        prependDiagnosticEvent(
          events,
          {
            activityId: input.activityId,
            at: new Date().toISOString(),
            message:
              reportError instanceof Error
                ? `App audio event report failed: ${reportError.message}`
                : "App audio event report failed.",
            severity: "warning",
            stateRevision: input.stateRevision ?? null,
            turnState: turnStateRef.current,
            word: activityRef.current?.wordPlan.displayWord ?? null,
          },
          CONDUCTOR_DIAGNOSTIC_EVENT_LIMIT,
        ),
      );
    });
  }

  function setPracticeTurnState(
    state: PracticeTurnState,
    source: string,
    cue?: string,
    diagnosticContext = practiceContextForDiagnostics(),
  ): void {
    if (turnStateRef.current === "app_audio_playing" && state === "coach_speaking") {
      return;
    }

    setTurnState(state);
    setTurnStateSource(source);
    setTurnStateLog((events) =>
      prependDiagnosticEvent(events, {
        at: new Date().toISOString(),
        cue: cue ?? null,
        source,
        state,
        ...diagnosticContext,
      }),
    );
    if (cue) setPracticeCue(cue);
  }

  function beginLocalPlayback(source: string, cue?: string): number {
    playbackTokenRef.current += 1;
    const token = playbackTokenRef.current;
    activeAudioRef.current?.pause();
    activeAudioRef.current = null;
    realtimeHandleRef.current?.setRemoteAudioMuted(true);
    setPracticeTurnState("app_audio_playing", source, cue);
    return token;
  }

  function endLocalPlayback(
    token: number,
    nextTurnState: PracticeTurnState,
    source: string,
    cue?: string,
  ): void {
    if (playbackTokenRef.current !== token) return;

    realtimeHandleRef.current?.setRemoteAudioMuted(false);
    setPracticeTurnState(nextTurnState, source, cue);
  }

  async function playStepAudio(
    step: BlendStep | undefined,
    stepIndex: number,
    source: string,
  ): Promise<void> {
    if (!activity || !step) return;

    const asset = audioAssetForTarget(activity.audioAssets, step.id);
    if (!asset) {
      await playFallbackAudio(stepIndex, source);
      return;
    }

    await playAudioAsset(asset, {
      cue: `Listen: ${step.label}`,
      fallbackStepIndex: stepIndex,
      graphemeIds: step.graphemeIds,
      label: step.label,
      source,
    });
  }

  async function playFallbackAudio(stepIndex: number, source: string): Promise<void> {
    const token = beginLocalPlayback(source);
    playPlaceholderTone(stepIndex);
    await delay(230);
    endLocalPlayback(token, "waiting_for_tap", `${source}:fallback_done`);
  }

  async function playAudioAsset(
    asset: AudioAssetRef,
    input: {
      cue?: string;
      fallbackStepIndex: number;
      graphemeIds: string[];
      label: string;
      nextTurnState?: PracticeTurnState;
      source: string;
      stateRevision?: number | undefined;
    },
  ): Promise<void> {
    const sequenceId = `${asset.id}:${input.source}`;
    reportAppAudioLifecycle({
      activityId: activityRef.current?.id ?? "",
      event: "started",
      label: input.label,
      sequenceId,
      source: input.source,
      stateRevision: input.stateRevision ?? sessionRef.current?.stateRevision,
    });
    const token = beginLocalPlayback(input.source, input.cue);
    setActiveGraphemeIds(input.graphemeIds);
    const played = await playAudioAssetInSession(asset, token, input.fallbackStepIndex);
    endLocalPlayback(
      token,
      input.nextTurnState ?? "waiting_for_tap",
      `${input.source}:done`,
    );
    if (playbackTokenRef.current === token) {
      reportAppAudioLifecycle({
        activityId: activityRef.current?.id ?? "",
        error: played ? undefined : "Cached audio playback failed.",
        event: played ? "completed" : "failed",
        label: input.label,
        sequenceId,
        source: input.source,
        stateRevision: input.stateRevision ?? sessionRef.current?.stateRevision,
      });
    }
  }

  async function playAudioSequence(
    patch: Extract<UiPatch, { kind: "play_blend_sequence" }>,
  ): Promise<void> {
    const sequenceId = `${patch.activityId}:${patch.stateRevision ?? "none"}:${patch.steps
      .map((step) => step.stepId)
      .join("-")}`;
    reportAppAudioLifecycle({
      activityId: patch.activityId,
      event: "started",
      label: patch.steps.map((step) => step.label).join(" -> "),
      sequenceId,
      source: "ui_patch:play_blend_sequence",
      stateRevision: patch.stateRevision,
    });
    const token = beginLocalPlayback("ui_patch:play_blend_sequence", patch.cue);
    let sequencePlayed = true;

    for (const [stepOrder, step] of patch.steps.entries()) {
      if (playbackTokenRef.current !== token) {
        reportAppAudioLifecycle({
          activityId: patch.activityId,
          error: "Playback was interrupted.",
          event: "failed",
          label: patch.steps.map((item) => item.label).join(" -> "),
          sequenceId,
          source: "ui_patch:play_blend_sequence",
          stateRevision: patch.stateRevision,
        });
        return;
      }

      const stepIndex =
        stepIndexForPatch(activityRef.current, patch.activityId, step.stepId, step.label) ??
        stepOrder;
      setCurrentStepIndex(stepIndex);
      setActiveGraphemeIds(step.graphemeIds);
      setPracticeCue(`Listen: ${step.label}`);
      const played = await playAudioAssetInSession(step.asset, token, stepIndex);
      sequencePlayed = sequencePlayed && played;
      await delay(120);
    }

    endLocalPlayback(
      token,
      "processing",
      "ui_patch:play_blend_sequence:done",
    );
    reportAppAudioLifecycle({
      activityId: patch.activityId,
      error: sequencePlayed ? undefined : "One or more cached audio clips failed.",
      event: sequencePlayed ? "completed" : "failed",
      label: patch.steps.map((step) => step.label).join(" -> "),
      sequenceId,
      source: "ui_patch:play_blend_sequence",
      stateRevision: patch.stateRevision,
    });
  }

  async function playAudioAssetInSession(
    asset: AudioAssetRef,
    token: number,
    fallbackStepIndex: number,
  ): Promise<boolean> {
    const audio = new Audio(asset.url);
    activeAudioRef.current = audio;

    return new Promise<boolean>((resolvePlayback) => {
      let resolved = false;
      const finish = (played: boolean) => {
        if (resolved) return;
        resolved = true;
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
        resolvePlayback(played);
      };

      audio.addEventListener("ended", () => finish(true), { once: true });
      audio.addEventListener("pause", () => finish(false), { once: true });
      audio.addEventListener(
        "error",
        () => {
          if (playbackTokenRef.current === token) {
            setAudioError("Could not play cached audio.");
            playPlaceholderTone(fallbackStepIndex);
          }
          window.setTimeout(() => finish(false), 230);
        },
        { once: true },
      );

      audio.play().catch((playError: unknown) => {
        if (playbackTokenRef.current === token) {
          setAudioError(
            playError instanceof Error ? playError.message : "Could not play cached audio.",
          );
          playPlaceholderTone(fallbackStepIndex);
        }
        window.setTimeout(() => finish(false), 230);
      });
    });
  }

  return (
    <main className={`app-shell ${session && activity ? "has-diagnostics" : ""}`}>
      <section className="practice-surface" aria-labelledby="app-title">
        <header className="top-bar">
          <div>
            <p className="eyebrow">(hooked on)</p>
            <h1 id="app-title">Phonex</h1>
          </div>
          <div className="top-actions">
            <span className={`status-pill ${health?.ok ? "is-ready" : ""}`}>
              {connectionLabel}
            </span>
            <label className="debug-toggle">
              <input
                checked={showDebugLabels}
                type="checkbox"
                onChange={(event) => setShowDebugLabels(event.currentTarget.checked)}
              />
              <span>Debug labels</span>
            </label>
          </div>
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
              canGoPrevious={canGoPrevious}
              isAdvancing={isAdvancing}
              showDebugLabels={showDebugLabels}
              turnState={turnState}
              onListen={handleListen}
              onMyTurn={handleMyTurn}
              onNext={handleNextActivity}
              onPrevious={handlePreviousActivity}
              onGraphemeTap={handleGraphemeTap}
              onStepTap={handleStepTap}
            />

            <VoiceControls
              canStart={voiceStartReadiness.canStart}
              isMuted={voiceMuted}
              startReadiness={voiceStartReadiness}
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
              showDebugLabels={showDebugLabels}
              toolEvents={toolEvents}
              turnState={turnState}
              turnStateSource={turnStateSource}
              uiPatchCount={uiPatchCount}
              voiceStartReadiness={voiceStartReadiness}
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
      {session && activity ? (
        <DiagnosticPanel
          activeStep={activeStep}
          activity={activity}
          copyState={diagnosticCopyState}
          diagnosticText={diagnosticText}
          diagnosticTextRef={diagnosticTextRef}
          eventStreamStatus={eventStreamStatus}
          lastUiPatchKind={lastUiPatchKind}
          micActivity={micActivity}
          realtimeEvents={realtimeEventLog}
          conductorLog={conductorLog}
          toolEvents={toolEvents}
          turnState={turnState}
          turnStateLog={turnStateLog}
          turnStateSource={turnStateSource}
          uiPatchLog={uiPatchLog}
          voiceEventCount={voiceEventCount}
          voiceLastEventType={voiceLastEventType}
          voiceStatus={voiceStatus}
          onCopyDiagnostics={handleCopyDiagnostics}
        />
      ) : null}
    </main>
  );
}

function audioAssetForTarget(
  audioAssets: AudioAssetRef[],
  targetId: string,
): AudioAssetRef | undefined {
  return audioAssets.find((asset) => asset.stepId === targetId);
}

function mergeAudioAsset(
  audioAssets: AudioAssetRef[],
  asset: AudioAssetRef,
): AudioAssetRef[] {
  if (
    audioAssets.some(
      (candidate) => candidate.id === asset.id && candidate.stepId === asset.stepId,
    )
  ) {
    return audioAssets;
  }

  return [...audioAssets, asset];
}

function stepIndexForGrapheme(activity: Activity, graphemeId: string): number | null {
  const index = activity.wordPlan.blendSteps.findIndex((step) =>
    step.graphemeIds.includes(graphemeId),
  );

  return index >= 0 ? index : null;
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

function practiceDiagnosticContextFromActivity(
  activity: Activity | null,
  stepIndex: number,
): {
  activityId: string | null;
  stepLabel: string | null;
  word: string | null;
} {
  const step = activity?.wordPlan.blendSteps[stepIndex] ?? null;

  return {
    activityId: activity?.id ?? null,
    stepLabel: step?.label ?? null,
    word: activity?.wordPlan.displayWord ?? null,
  };
}

function prependDiagnosticEvent<T>(
  events: T[],
  event: T,
  limit = DIAGNOSTIC_EVENT_LIMIT,
): T[] {
  return [event, ...events].slice(0, limit);
}

function patchLabelForDiagnostics(patch: UiPatch): string | null {
  if (patch.kind === "show_activity") return patch.activity.wordPlan.displayWord;
  if (patch.kind === "set_phase") return patch.phase;
  if (patch.kind === "highlight") return patch.label;
  if (patch.kind === "play_audio_and_highlight") return patch.label;
  if (patch.kind === "play_blend_sequence") {
    return patch.steps.map((step) => step.label).join(" -> ");
  }
  if (patch.kind === "set_turn_state") return patch.state;
  if (patch.kind === "show_choices") return `${patch.choices.length} choices`;
  if (patch.kind === "debug_event") return patch.message;
  if (patch.kind === "session_ended") return patch.session.status;
  return null;
}

function patchActivityIdForDiagnostics(patch: UiPatch): string | null {
  if (patch.kind === "show_activity") return patch.activity.id;
  if (
    patch.kind === "set_phase" ||
    patch.kind === "highlight" ||
    patch.kind === "play_audio_and_highlight" ||
    patch.kind === "play_blend_sequence"
  ) {
    return patch.activityId;
  }
  return null;
}

function timeLabel(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function detailsLabel(details: Record<string, string | number | boolean | null>): string {
  const entries = Object.entries(details);
  if (entries.length === 0) return "no details";

  return entries
    .map(([key, value]) => `${key}=${value === null ? "null" : String(value)}`)
    .join(", ");
}

function summarizeToolArguments(
  value: unknown,
): Record<string, string | number | boolean | null> {
  const record = objectRecord(value);
  if (!record) return {};

  const summary: Record<string, string | number | boolean | null> = {};
  addDiagnosticField(summary, "stateRevision", numberField(record, "stateRevision"));
  addDiagnosticField(summary, "activityId", stringFieldFromRecord(record, "activityId"));
  addDiagnosticField(summary, "stepId", stringFieldFromRecord(record, "stepId"));
  addDiagnosticField(summary, "label", stringFieldFromRecord(record, "label"));
  addDiagnosticField(summary, "reason", stringFieldFromRecord(record, "reason"));
  addDiagnosticField(summary, "outcome", stringFieldFromRecord(record, "outcome"));
  addDiagnosticField(summary, "note", stringFieldFromRecord(record, "note"));
  return summary;
}

function summarizeToolResult(
  value: unknown,
): Record<string, string | number | boolean | null> {
  const record = objectRecord(value);
  if (!record) return {};

  const currentState = objectRecord(record.currentState);
  const currentActivity = objectRecord(currentState?.currentActivity);
  const learnerTarget = objectRecord(currentState?.learnerTarget);
  const audioReadiness = objectRecord(currentState?.audioReadiness);
  const debug = objectRecord(record.debug);
  const uiPatches = Array.isArray(record.uiPatches) ? record.uiPatches : [];
  const patchKinds = uiPatches
    .map((patch) => objectRecord(patch)?.kind)
    .filter((kind): kind is string => typeof kind === "string");

  const summary: Record<string, string | number | boolean | null> = {};
  addDiagnosticField(summary, "ok", booleanField(record, "ok"));
  addDiagnosticField(summary, "staleRequest", booleanField(record, "staleRequest"));
  addDiagnosticField(summary, "stateRevision", numberField(record, "stateRevision"));
  addDiagnosticField(
    summary,
    "currentActivityId",
    stringFieldFromRecord(currentActivity, "id"),
  );
  addDiagnosticField(summary, "currentWord", stringFieldFromRecord(currentActivity, "word"));
  addDiagnosticField(
    summary,
    "nextExpectedAction",
    stringFieldFromRecord(currentState, "nextExpectedAction"),
  );
  addDiagnosticField(
    summary,
    "conductorPhase",
    stringFieldFromRecord(currentState, "conductorPhase"),
  );
  addDiagnosticField(
    summary,
    "learnerTarget",
    stringFieldFromRecord(learnerTarget, "expectedAttemptCue"),
  );
  addDiagnosticField(
    summary,
    "learnerPrompt",
    stringFieldFromRecord(learnerTarget, "learnerPrompt"),
  );
  addDiagnosticField(
    summary,
    "completedRepeats",
    numberField(learnerTarget, "completedRepeats"),
  );
  addDiagnosticField(summary, "repeatTarget", numberField(learnerTarget, "repeatTarget"));
  addDiagnosticField(
    summary,
    "audioAssetsReady",
    booleanField(audioReadiness, "assetsReady"),
  );
  addDiagnosticField(
    summary,
    "appAudioState",
    stringFieldFromRecord(audioReadiness, "appAudioState"),
  );
  addDiagnosticField(summary, "uiPatchCount", uiPatches.length);
  addDiagnosticField(summary, "uiPatchKinds", patchKinds.join(", ") || null);
  addDiagnosticField(
    summary,
    "coachDirective",
    stringFieldFromRecord(record, "coachDirective"),
  );
  addDiagnosticField(summary, "spokenPrompt", stringFieldFromRecord(record, "spokenPrompt"));
  addDiagnosticField(summary, "advancement", stringFieldFromRecord(debug, "advancement"));
  addDiagnosticField(summary, "expected", stringFieldFromRecord(debug, "expected"));
  addDiagnosticField(summary, "heard", stringFieldFromRecord(debug, "heard"));
  addDiagnosticField(
    summary,
    "matchedExpected",
    booleanField(debug, "matchedExpected"),
  );
  addDiagnosticField(
    summary,
    "confidenceLabel",
    stringFieldFromRecord(debug, "confidenceLabel"),
  );
  addDiagnosticField(summary, "reason", stringFieldFromRecord(debug, "reason"));
  return summary;
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function addDiagnosticField(
  target: Record<string, string | number | boolean | null>,
  key: string,
  value: string | number | boolean | null,
): void {
  if (value === null) return;
  target[key] = value;
}

function stringFieldFromRecord(
  record: Record<string, unknown> | null,
  field: string,
): string | null {
  const value = record?.[field];
  return typeof value === "string" ? value : null;
}

function numberField(record: Record<string, unknown> | null, field: string): number | null {
  const value = record?.[field];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function booleanField(
  record: Record<string, unknown> | null,
  field: string,
): boolean | null {
  const value = record?.[field];
  return typeof value === "boolean" ? value : null;
}

function practiceTurnStateFromRealtimeEvent(type: string): PracticeTurnState | null {
  if (type.includes("input_audio_buffer.speech_started")) return "listening_for_attempt";
  if (type.includes("input_audio_buffer.speech_stopped")) return "processing";
  if (
    type.includes("response.audio.delta") ||
    type.includes("response.audio_transcript.delta") ||
    type.includes("response.output_audio.delta")
  ) {
    return "coach_speaking";
  }

  return null;
}

function turnStateLabel(state: PracticeTurnState): string {
  if (state === "coach_speaking") return "Coach speaking";
  if (state === "app_audio_playing") return "Sound playing";
  if (state === "waiting_for_tap") return "Waiting";
  if (state === "listening_for_attempt") return "Listening";
  if (state === "processing") return "Thinking";
  return "Ready";
}

function PracticeActivity(props: {
  activity: Activity;
  activeStep: BlendStep | null;
  highlightedGraphemeIds: Set<string>;
  audioStatus: AudioLoadState;
  canGoPrevious: boolean;
  isAdvancing: boolean;
  showDebugLabels: boolean;
  turnState: PracticeTurnState;
  onGraphemeTap: (grapheme: GraphemePlan) => void;
  onListen: () => void;
  onMyTurn: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onStepTap: (step: BlendStep, stepIndex: number) => void;
}) {
  return (
    <section className="activity-stage" aria-label="Practice activity">
      <div className={`turn-state is-${props.turnState}`}>
        <span className="turn-state-dot" aria-hidden="true" />
        <strong>{turnStateLabel(props.turnState)}</strong>
        {props.showDebugLabels ? <span>{props.turnState}</span> : null}
      </div>

      <div className="word-card" aria-label={`Current word ${props.activity.wordPlan.displayWord}`}>
        {props.activity.wordPlan.graphemes.map((grapheme) => (
          <Grapheme
            key={grapheme.id}
            grapheme={grapheme}
            isHighlighted={props.highlightedGraphemeIds.has(grapheme.id)}
            showDebugLabels={props.showDebugLabels}
            onTap={() => props.onGraphemeTap(grapheme)}
          />
        ))}
      </div>

      <div className="blend-readout" aria-live="polite">
        {props.activeStep?.label ?? props.activity.wordPlan.displayWord}
      </div>

      <div className="stepper-row" role="group" aria-label="Blend steps">
        {props.activity.wordPlan.blendSteps.map((step, index) => {
          const isActive = props.activeStep?.id === step.id;

          return (
            <button
              aria-label={`Play blend step ${step.label}`}
              aria-pressed={isActive}
              className={`step-dot ${isActive ? "is-active" : ""}`}
              key={step.id}
              title={`Play ${step.label}`}
              type="button"
              onClick={() => props.onStepTap(step, index)}
            >
              <span className="step-dot-core" aria-hidden="true" />
              <span className="step-label">{step.label}</span>
              {props.showDebugLabels ? <span className="debug-label">{step.id}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="control-row">
        <button
          aria-label="Previous word"
          className="icon-control"
          disabled={!props.canGoPrevious || props.isAdvancing}
          title="Previous word"
          type="button"
          onClick={props.onPrevious}
        >
          <span className="control-glyph" aria-hidden="true">
            &larr;
          </span>
          {props.showDebugLabels ? <span>Previous</span> : null}
        </button>
        <button
          aria-label="Hear the sound"
          className="icon-control"
          title="Hear the sound"
          type="button"
          onClick={props.onListen}
        >
          <span className="control-glyph" aria-hidden="true">
            &#9654;
          </span>
          {props.showDebugLabels ? <span>Listen</span> : null}
        </button>
        <button
          aria-label="My turn"
          className="icon-control"
          title="My turn"
          type="button"
          onClick={props.onMyTurn}
        >
          <span className="control-icon control-icon-mic" aria-hidden="true">
            <span />
          </span>
          {props.showDebugLabels ? <span>My turn</span> : null}
        </button>
        <button
          aria-label="Next word"
          className="icon-control"
          disabled={props.isAdvancing}
          title="Next word"
          type="button"
          onClick={props.onNext}
        >
          <span className="control-glyph" aria-hidden="true">
            &rarr;
          </span>
          {props.showDebugLabels ? <span>Next</span> : null}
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
  startReadiness: VoiceStartReadiness;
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
        <span>{props.startReadiness.reason}</span>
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

function Grapheme(props: {
  grapheme: GraphemePlan;
  isHighlighted: boolean;
  onTap: () => void;
  showDebugLabels: boolean;
}) {
  return (
    <button
      aria-label={`Hear ${props.grapheme.displayLabel} sound`}
      className={`grapheme ${props.isHighlighted ? "is-highlighted" : ""}`}
      title={`Hear ${props.grapheme.displayLabel}`}
      type="button"
      onClick={props.onTap}
    >
      {props.grapheme.displayLabel}
      {props.showDebugLabels ? <span className="grapheme-debug">{props.grapheme.id}</span> : null}
    </button>
  );
}

function DiagnosticPanel(props: {
  activeStep: BlendStep | null;
  activity: Activity;
  copyState: DiagnosticCopyState;
  diagnosticText: string;
  diagnosticTextRef: RefObject<HTMLTextAreaElement | null>;
  eventStreamStatus: EventStreamState;
  lastUiPatchKind: string | null;
  micActivity: MicActivitySummary | null;
  conductorLog: ConductorDiagnosticEvent[];
  realtimeEvents: RealtimeDiagnosticEvent[];
  toolEvents: ToolEvent[];
  turnState: PracticeTurnState;
  turnStateLog: TurnStateDiagnosticEvent[];
  turnStateSource: string;
  uiPatchLog: UiPatchDiagnosticEvent[];
  voiceEventCount: number;
  voiceLastEventType: string | null;
  voiceStatus: RealtimeClientState;
  onCopyDiagnostics: () => void;
}) {
  const latestToolEvent = props.toolEvents[0] ?? null;

  return (
    <aside className="diagnostic-panel" aria-label="Realtime diagnostics">
      <div className="diagnostic-header">
        <div>
          <span className="field-label">Realtime</span>
          <h2>Diagnostics</h2>
        </div>
        <button
          className="diagnostic-copy-button"
          type="button"
          onClick={props.onCopyDiagnostics}
        >
          Copy JSON
        </button>
      </div>
      <p className="diagnostic-copy-state" aria-live="polite">
        {props.copyState === "copied"
          ? "Copied."
          : props.copyState === "selected"
            ? "Selected. Press Cmd+C."
          : props.copyState === "error"
            ? "Copy failed."
            : "Ready to copy."}
      </p>

      <div className="diagnostic-grid">
        <div className="diagnostic-card">
          <span className="field-label">Activity</span>
          <strong>{props.activity.wordPlan.displayWord}</strong>
          <span>{props.activeStep?.label ?? "no active step"}</span>
        </div>
        <div className="diagnostic-card">
          <span className="field-label">Turn</span>
          <strong>{turnStateLabel(props.turnState)}</strong>
          <span>{props.turnStateSource}</span>
        </div>
        <div className="diagnostic-card">
          <span className="field-label">Local mic</span>
          <strong>
            {props.micActivity
              ? props.micActivity.detected
                ? "Energy seen"
                : "Quiet"
              : "No sample"}
          </strong>
          <span>
            rms {props.micActivity?.rms ?? "n/a"} · peak{" "}
            {props.micActivity?.peak ?? "n/a"}
          </span>
        </div>
        <div className="diagnostic-card">
          <span className="field-label">Provider</span>
          <strong>{voiceStatusLabel(props.voiceStatus)}</strong>
          <span>
            {props.voiceEventCount} events
            {props.voiceLastEventType ? ` · ${props.voiceLastEventType}` : ""}
          </span>
        </div>
        <div className="diagnostic-card">
          <span className="field-label">UI patches</span>
          <strong>{eventStreamStatusLabel(props.eventStreamStatus)}</strong>
          <span>{props.lastUiPatchKind ?? "none"}</span>
        </div>
        <div className="diagnostic-card">
          <span className="field-label">Latest tool</span>
          <strong>{latestToolEvent?.toolName ?? "none"}</strong>
          <span>{latestToolEvent?.status ?? "no tool events"}</span>
        </div>
      </div>

      <DiagnosticEventList
        emptyLabel="No Realtime events yet."
        title="Realtime events"
        events={props.realtimeEvents.slice(0, 8).map((event) => ({
          id: `${event.at}-${event.type}`,
          meta: `${event.word ?? "no word"} · ${event.stepLabel ?? "no step"} · ${
            event.turnState
          }`,
          primary: event.type,
          secondary: detailsLabel(event.details),
          time: event.at,
        }))}
      />

      <DiagnosticEventList
        emptyLabel="No turn-state changes yet."
        title="Turn states"
        events={props.turnStateLog.slice(0, 8).map((event) => ({
          id: `${event.at}-${event.source}`,
          meta: `${event.word ?? "no word"} · ${event.stepLabel ?? "no step"}`,
          primary: `${event.state} · ${event.source}`,
          secondary: event.cue ?? "no cue",
          time: event.at,
        }))}
      />

      <DiagnosticEventList
        emptyLabel="No conductor events yet."
        title="Conductor"
        events={props.conductorLog
          .slice(0, CONDUCTOR_DIAGNOSTIC_EVENT_LIMIT)
          .map((event) => ({
            id: `${event.at}-${event.message}`,
            meta: `${event.word ?? "no word"} · ${event.turnState}${
              event.stateRevision === null ? "" : ` · rev ${event.stateRevision}`
            }`,
            primary: event.message,
            secondary: event.severity,
            time: event.at,
          }))}
      />

      <DiagnosticEventList
        emptyLabel="No UI patches yet."
        title="UI patches"
        events={props.uiPatchLog.slice(0, 8).map((event) => ({
          id: `${event.at}-${event.kind}`,
          meta: `${event.word ?? "no word"} · ${event.turnState}${
            event.stateRevision === null ? "" : ` · rev ${event.stateRevision}`
          }`,
          primary: `${event.kind}${event.label ? ` · ${event.label}` : ""}`,
          secondary:
            event.stepCount === null
              ? event.cue ?? "no cue"
              : `${event.stepCount} steps · ${event.cue ?? "no cue"}`,
          time: event.at,
        }))}
      />

      <label className="diagnostic-json">
        <span className="field-label">Copyable payload</span>
        <textarea
          readOnly
          ref={props.diagnosticTextRef}
          spellCheck={false}
          value={props.diagnosticText}
        />
      </label>
    </aside>
  );
}

function DiagnosticEventList(props: {
  emptyLabel: string;
  events: Array<{
    id: string;
    meta: string;
    primary: string;
    secondary: string;
    time: string;
  }>;
  title: string;
}) {
  return (
    <section className="diagnostic-event-section">
      <h3>{props.title}</h3>
      {props.events.length > 0 ? (
        <div className="diagnostic-event-list">
          {props.events.map((event, index) => (
            <div className="diagnostic-event-row" key={`${event.id}-${index}`}>
              <span>{timeLabel(event.time)}</span>
              <strong>{event.primary}</strong>
              <span>{event.meta}</span>
              <small>{event.secondary}</small>
            </div>
          ))}
        </div>
      ) : (
        <p className="diagnostic-empty">{props.emptyLabel}</p>
      )}
    </section>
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
  showDebugLabels: boolean;
  toolEvents: ToolEvent[];
  turnState: PracticeTurnState;
  turnStateSource: string;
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
  voiceStartReadiness: VoiceStartReadiness;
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
          <span className="field-label">State revision</span>
          <span>{props.session.stateRevision}</span>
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
          <span className="field-label">Navigation</span>
          <span>
            {props.debug?.navigation
              ? `${props.debug.navigation.direction} · ${props.debug.navigation.source}`
              : "none"}
          </span>
        </div>
        <div>
          <span className="field-label">Debug labels</span>
          <span>{props.showDebugLabels ? "visible" : "hidden"}</span>
        </div>
        <div>
          <span className="field-label">Turn state</span>
          <span>
            {props.turnState} · {props.turnStateSource}
          </span>
        </div>
        <div>
          <span className="field-label">Audio cache</span>
          <span>{audioStatusLabel(props.audioStatus)}</span>
        </div>
        <div>
          <span className="field-label">Audio clips</span>
          <span>
            {props.activity.audioAssets.length} /{" "}
            {props.activity.wordPlan.blendSteps.length + props.activity.wordPlan.graphemes.length}
          </span>
        </div>
        <div>
          <span className="field-label">Voice status</span>
          <span>{voiceStatusLabel(props.voiceStatus)}</span>
        </div>
        <div>
          <span className="field-label">Voice start</span>
          <span>
            {props.voiceStartReadiness.canStart ? "ready" : props.voiceStartReadiness.reason}
          </span>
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
            <div className="audio-asset-row" key={`${asset.id}-${asset.stepId ?? asset.label}`}>
              <div>
                <span className="field-label">{asset.kind}</span>
                <span>
                  {asset.label} · {asset.stepId ?? "no target"} · {asset.voice}
                </span>
                <span className="asset-debug-text">{asset.inputText}</span>
                <span className="asset-debug-text">{asset.instructions}</span>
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
