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
  type: string;
};

export type RealtimeClientCallbacks = {
  onCallReady?: (call: RealtimeCallResponse) => void;
  onError?: (message: string) => void;
  onEvent?: (event: RealtimeEventSummary) => void;
  onStateChange?: (state: RealtimeClientState) => void;
};

export type RealtimeClientHandle = {
  call: RealtimeCallResponse;
  close: () => void;
  setMuted: (muted: boolean) => void;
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

  try {
    callbacks?.onStateChange?.("requesting_microphone");
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true });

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
      dataChannel?.send(JSON.stringify(buildGreetingEvent()));
    });
    dataChannel.addEventListener("message", (event) => {
      callbacks?.onEvent?.({
        at: new Date().toISOString(),
        type: eventTypeFromMessage(event.data),
      });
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
    };
  } catch (error) {
    closeRealtimeResources({
      dataChannel,
      localStream,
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
  peerConnection: RTCPeerConnection | null;
  remoteAudio: HTMLAudioElement | null;
}): void {
  input.dataChannel?.close();
  input.peerConnection?.close();

  for (const track of input.localStream?.getTracks() ?? []) {
    track.stop();
  }

  input.remoteAudio?.pause();
  input.remoteAudio?.remove();
}

function buildGreetingEvent() {
  return {
    type: "response.create",
    response: {
      output_modalities: ["audio"],
      input: [
        {
          type: "message",
          role: "user",
          content: [
            {
              type: "input_text",
              text: "Start the session with one short greeting and invite me to press Listen or use the slider.",
            },
          ],
        },
      ],
    },
  };
}

function eventTypeFromMessage(data: unknown): string {
  if (typeof data !== "string") return "message";

  try {
    const parsed = JSON.parse(data) as unknown;
    if (typeof parsed === "object" && parsed && "type" in parsed) {
      return String(parsed.type);
    }
  } catch {
    return "message";
  }

  return "message";
}
