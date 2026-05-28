import type { RealtimeCallResponse } from "@phonex/shared/api";

import { createRealtimeCall } from "./api.js";

export type RealtimeClientState =
  | "idle"
  | "requesting_microphone"
  | "connecting"
  | "connected"
  | "muted"
  | "closed"
  | "error";

export type RealtimeEventSummary = {
  at: string;
  details: Record<string, string | number | boolean | null>;
  type: string;
};

export type MicActivitySummary = {
  at: string;
  detected: boolean;
  peak: number;
  rms: number;
};

export type RealtimeClientCallbacks = {
  onCallReady?: (call: RealtimeCallResponse) => void;
  onError?: (message: string) => void;
  onEvent?: (event: RealtimeEventSummary) => void;
  onMicActivity?: (activity: MicActivitySummary) => void;
  onStateChange?: (state: RealtimeClientState) => void;
};

export type RealtimeClientHandle = {
  call: RealtimeCallResponse;
  close: () => void;
  setMuted: (muted: boolean) => void;
  setRemoteAudioMuted: (muted: boolean) => void;
};

export async function startRealtimeSession(input: {
  callbacks?: RealtimeClientCallbacks;
  sessionId: string;
}): Promise<RealtimeClientHandle> {
  const callbacks = input.callbacks;
  let localStream: MediaStream | null = null;
  let remoteAudio: HTMLAudioElement | null = null;
  let peerConnection: RTCPeerConnection | null = null;
  let dataChannel: RTCDataChannel | null = null;
  let micActivityMeter: MicActivityMeter | null = null;

  try {
    callbacks?.onStateChange?.("requesting_microphone");
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micActivityMeter = startMicActivityMeter(localStream, callbacks);

    callbacks?.onStateChange?.("connecting");
    peerConnection = new RTCPeerConnection();
    remoteAudio = document.createElement("audio");
    remoteAudio.autoplay = true;
    remoteAudio.hidden = true;
    document.body.appendChild(remoteAudio);

    peerConnection.ontrack = (event) => {
      if (!remoteAudio) return;
      remoteAudio.srcObject = event.streams[0] ?? null;
      void remoteAudio.play().catch((error: unknown) => {
        callbacks?.onError?.(error instanceof Error ? error.message : "Remote audio failed.");
      });
    };

    peerConnection.onconnectionstatechange = () => {
      if (!peerConnection) return;
      if (peerConnection.connectionState === "connected") {
        callbacks?.onStateChange?.("connected");
      }
      if (
        peerConnection.connectionState === "closed" ||
        peerConnection.connectionState === "disconnected"
      ) {
        callbacks?.onStateChange?.("closed");
      }
      if (peerConnection.connectionState === "failed") {
        callbacks?.onStateChange?.("error");
      }
    };

    for (const track of localStream.getAudioTracks()) {
      peerConnection.addTrack(track, localStream);
    }

    dataChannel = peerConnection.createDataChannel("oai-events");
    dataChannel.addEventListener("open", () => {
      callbacks?.onStateChange?.("connected");
    });
    dataChannel.addEventListener("message", (event) => {
      callbacks?.onEvent?.(eventSummaryFromMessage(event.data));
    });
    dataChannel.addEventListener("error", () => {
      callbacks?.onError?.("Realtime data channel error.");
    });

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    if (!offer.sdp) {
      throw new Error("Browser did not create an SDP offer.");
    }

    const call = await createRealtimeCall({
      sessionId: input.sessionId,
      sdpOffer: offer.sdp,
    });
    callbacks?.onCallReady?.(call);

    await peerConnection.setRemoteDescription({
      type: "answer",
      sdp: call.sdp,
    });

    return {
      call,
      close: () => {
        closeRealtimeResources({
          dataChannel,
          localStream,
          micActivityMeter,
          peerConnection,
          remoteAudio,
        });
        callbacks?.onStateChange?.("closed");
      },
      setMuted: (muted: boolean) => {
        for (const track of localStream?.getAudioTracks() ?? []) {
          track.enabled = !muted;
        }
        callbacks?.onStateChange?.(muted ? "muted" : "connected");
      },
      setRemoteAudioMuted: (muted: boolean) => {
        if (remoteAudio) remoteAudio.muted = muted;
      },
    };
  } catch (error) {
    closeRealtimeResources({
      dataChannel,
      localStream,
      micActivityMeter,
      peerConnection,
      remoteAudio,
    });
    callbacks?.onStateChange?.("error");
    callbacks?.onError?.(
      error instanceof Error ? error.message : "Could not start Realtime voice.",
    );
    throw error;
  }
}

function closeRealtimeResources(input: {
  dataChannel: RTCDataChannel | null;
  localStream: MediaStream | null;
  micActivityMeter: MicActivityMeter | null;
  peerConnection: RTCPeerConnection | null;
  remoteAudio: HTMLAudioElement | null;
}): void {
  input.micActivityMeter?.close();
  input.dataChannel?.close();
  input.peerConnection?.close();

  for (const track of input.localStream?.getTracks() ?? []) {
    track.stop();
  }

  input.remoteAudio?.pause();
  input.remoteAudio?.remove();
}

type MicActivityMeter = {
  close: () => void;
};

function startMicActivityMeter(
  stream: MediaStream,
  callbacks: RealtimeClientCallbacks | undefined,
): MicActivityMeter | null {
  const audioWindow = window as Window &
    typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  const AudioContextClass = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;

  if (!AudioContextClass || !callbacks?.onMicActivity) return null;

  const context = new AudioContextClass();
  const analyser = context.createAnalyser();
  const source = context.createMediaStreamSource(stream);
  let animationFrame = 0;
  let lastDetected = false;
  let lastEmitAt = 0;

  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.2;
  const samples = new Uint8Array(analyser.fftSize);
  source.connect(analyser);
  void context.resume().catch(() => undefined);

  const tick = (timestamp: number) => {
    analyser.getByteTimeDomainData(samples);

    let sumSquares = 0;
    let peak = 0;
    for (const sample of samples) {
      const normalized = Math.abs(sample - 128) / 128;
      sumSquares += normalized * normalized;
      if (normalized > peak) peak = normalized;
    }

    const rms = Math.sqrt(sumSquares / samples.length);
    const detected = rms >= 0.018 || peak >= 0.11;

    if (detected !== lastDetected || timestamp - lastEmitAt >= 150) {
      callbacks.onMicActivity?.({
        at: new Date().toISOString(),
        detected,
        peak: roundLevel(peak),
        rms: roundLevel(rms),
      });
      lastDetected = detected;
      lastEmitAt = timestamp;
    }

    animationFrame = window.requestAnimationFrame(tick);
  };

  animationFrame = window.requestAnimationFrame(tick);

  return {
    close: () => {
      window.cancelAnimationFrame(animationFrame);
      source.disconnect();
      analyser.disconnect();
      void context.close().catch(() => undefined);
    },
  };
}

function roundLevel(level: number): number {
  return Math.round(level * 1000) / 1000;
}

function eventSummaryFromMessage(data: unknown): RealtimeEventSummary {
  if (typeof data !== "string") {
    return {
      at: new Date().toISOString(),
      details: {},
      type: "message",
    };
  }

  try {
    const parsed = JSON.parse(data) as unknown;
    if (typeof parsed === "object" && parsed && "type" in parsed) {
      return {
        at: new Date().toISOString(),
        details: eventDetails(parsed as Record<string, unknown>),
        type: String(parsed.type),
      };
    }
  } catch {
    return {
      at: new Date().toISOString(),
      details: {
        parseError: true,
      },
      type: "message",
    };
  }

  return {
    at: new Date().toISOString(),
    details: {},
    type: "message",
  };
}

function eventDetails(
  event: Record<string, unknown>,
): Record<string, string | number | boolean | null> {
  const details: Record<string, string | number | boolean | null> = {};

  copyPrimitive(details, event, "event_id");
  copyPrimitive(details, event, "item_id");
  copyPrimitive(details, event, "response_id");
  copyPrimitive(details, event, "call_id");
  copyPrimitive(details, event, "name");

  const item = event.item;
  if (item && typeof item === "object") {
    copyPrimitive(details, item as Record<string, unknown>, "type", "item_type");
    copyPrimitive(details, item as Record<string, unknown>, "name", "item_name");
  }

  const error = event.error;
  if (error && typeof error === "object") {
    copyPrimitive(details, error as Record<string, unknown>, "type", "error_type");
    copyPrimitive(details, error as Record<string, unknown>, "code", "error_code");
    copyPrimitive(details, error as Record<string, unknown>, "message", "error_message");
  }

  for (const field of ["text", "transcript", "delta", "arguments"]) {
    const value = event[field];
    if (typeof value === "string") {
      details[`${field}_length`] = value.length;
    }
  }

  return details;
}

function copyPrimitive(
  output: Record<string, string | number | boolean | null>,
  input: Record<string, unknown>,
  inputKey: string,
  outputKey = inputKey,
): void {
  const value = input[inputKey];
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    output[outputKey] = value;
  }
}
