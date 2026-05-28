import type {
  ActivityResponse,
  CreateDevProfileResponse,
  HealthResponse,
  PrewarmAudioAssetsResponse,
  RealtimeCallResponse,
  SessionAppAudioEventRequest,
  SessionAppAudioEventResponse,
  SessionResponse,
  ToolEventsResponse,
} from "@phonex/shared/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  const payload = (await response.json()) as unknown;
  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload && "detail" in payload
        ? String(payload.detail)
        : response.statusText;
    throw new Error(detail);
  }

  return payload as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export function createDevProfile(): Promise<CreateDevProfileResponse> {
  return request<CreateDevProfileResponse>("/api/profiles/dev", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function createSession(profileId: string): Promise<SessionResponse> {
  return request<SessionResponse>("/api/sessions", {
    method: "POST",
    body: JSON.stringify({ profileId, mode: "guided_practice" }),
  });
}

export function getSession(sessionId: string): Promise<SessionResponse> {
  return request<SessionResponse>(`/api/sessions/${encodeURIComponent(sessionId)}`);
}

export function getCurrentActivity(sessionId: string): Promise<ActivityResponse> {
  return request<ActivityResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/activity`,
  );
}

export function advanceActivity(sessionId: string): Promise<ActivityResponse> {
  return request<ActivityResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/activity/next`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}

export function previousActivity(sessionId: string): Promise<ActivityResponse> {
  return request<ActivityResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/activity/previous`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}

export function prewarmActivityAudio(activityId: string): Promise<PrewarmAudioAssetsResponse> {
  return request<PrewarmAudioAssetsResponse>("/api/audio-assets/prewarm", {
    method: "POST",
    body: JSON.stringify({ activityId }),
  });
}

export function getToolEvents(sessionId: string): Promise<ToolEventsResponse> {
  return request<ToolEventsResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/tool-events`,
  );
}

export function createSessionEventSource(sessionId: string): EventSource {
  return new EventSource(`/api/sessions/${encodeURIComponent(sessionId)}/events`);
}

export function reportAppAudioEvent(
  sessionId: string,
  event: SessionAppAudioEventRequest,
): Promise<SessionAppAudioEventResponse> {
  return request<SessionAppAudioEventResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/app-audio-event`,
    {
      method: "POST",
      body: JSON.stringify(event),
    },
  );
}

export async function createRealtimeCall(input: {
  sessionId: string;
  sdpOffer: string;
}): Promise<RealtimeCallResponse> {
  const response = await fetch(
    `/api/realtime/call?sessionId=${encodeURIComponent(input.sessionId)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/sdp",
      },
      body: input.sdpOffer,
    },
  );

  const payload = (await response.json()) as unknown;
  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload && "detail" in payload
        ? String(payload.detail)
        : response.statusText;
    throw new Error(detail);
  }

  return payload as RealtimeCallResponse;
}
