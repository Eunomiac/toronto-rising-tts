import {
  addSession,
  finishedSessions,
  finishSession,
  publicSessions,
  removeSession,
  type LibraryViewer,
  type SessionRecord,
} from "./sessions";

type FinishNotice = ReturnType<typeof finishedSessions>[number];

export class SessionRegistry implements DurableObject {
  constructor(private readonly ctx: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return Response.json({ error: "Expected a WebSocket" }, { status: 426 });
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === "GET" && url.pathname === "/list") {
      const asKey = url.searchParams.get("as");
      const list = await this.read();
      if (!asKey) return Response.json({ sessions: [] });
      return Response.json({ sessions: publicSessions(list, asKey as LibraryViewer) });
    }

    if (request.method === "GET" && url.pathname === "/finished") {
      return Response.json({ sessions: finishedSessions(await this.read()) });
    }

    if (request.method === "POST" && url.pathname === "/add") {
      const session = (await request.json()) as SessionRecord;
      const list = addSession(await this.read(), session);
      await this.ctx.storage.put("sessions", list);
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/finish") {
      const body = (await request.json()) as { sessionId?: string; finalTotal?: number | null };
      if (!body.sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      const before = await this.read();
      const existing = before.find((session) => session.id === body.sessionId);
      if (!existing) return Response.json({ error: "Unknown session" }, { status: 404 });
      const already = existing.status === "finished";
      const list = finishSession(before, body.sessionId, body.finalTotal ?? null);
      await this.ctx.storage.put("sessions", list);
      if (!already) {
        const notice = finishedSessions(list).find((session) => session.sessionId === body.sessionId);
        if (notice) this.broadcast(notice);
      }
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/remove") {
      const body = (await request.json()) as { sessionId?: string };
      if (!body.sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      await this.ctx.storage.put("sessions", removeSession(await this.read(), body.sessionId));
      return Response.json({ ok: true });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage() {
    // The dashboard listens. It does not send commands down this socket.
  }

  async webSocketClose(ws: WebSocket) {
    ws.close();
  }

  private async read(): Promise<SessionRecord[]> {
    return (await this.ctx.storage.get<SessionRecord[]>("sessions")) ?? [];
  }

  private broadcast(notice: FinishNotice) {
    const message = JSON.stringify({ type: "finished", ...notice });
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        // A dropped dashboard socket is recovered by the next GET.
      }
    }
  }
}
