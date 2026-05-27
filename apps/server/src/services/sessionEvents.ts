import type { ServerResponse } from "node:http";

import { SessionEventSchema, UiPatchSchema, type UiPatch } from "@phonex/shared/api";

type Client = {
  id: number;
  response: ServerResponse;
};

class SessionEventHub {
  private clientsBySession = new Map<string, Map<number, Client>>();
  private nextClientId = 1;

  subscribe(sessionId: string, response: ServerResponse): () => void {
    const id = this.nextClientId;
    this.nextClientId += 1;

    const clients = this.clientsBySession.get(sessionId) ?? new Map<number, Client>();
    clients.set(id, { id, response });
    this.clientsBySession.set(sessionId, clients);

    sendSse(response, "ready", {
      type: "ready",
      sessionId,
      createdAt: new Date().toISOString(),
    });

    return () => {
      const current = this.clientsBySession.get(sessionId);
      current?.delete(id);
      if (current?.size === 0) {
        this.clientsBySession.delete(sessionId);
      }
    };
  }

  publishPatch(patch: UiPatch): void {
    const parsedPatch = UiPatchSchema.parse(patch);
    const event = SessionEventSchema.parse({
      type: "ui_patch",
      patch: parsedPatch,
      createdAt: new Date().toISOString(),
    });
    const clients = this.clientsBySession.get(parsedPatch.sessionId);

    if (!clients) return;

    for (const client of clients.values()) {
      sendSse(client.response, "ui_patch", event);
    }
  }
}

function sendSse(response: ServerResponse, event: string, payload: unknown): void {
  response.write(`event: ${event}\n`);
  response.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export const sessionEventHub = new SessionEventHub();
