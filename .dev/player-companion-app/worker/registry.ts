import { replaceProjectSessions } from "./projectDebugFixtures";
import { createStorytellerNotice, type NoticeDraft } from "./storytellerNotices";
import {
  addSession,
  applyComplicationsFinish,
  finishedSessions,
  finishSession,
  normalizeProjectStage,
  removeSession,
  updateSession,
  type SessionRecord,
} from "./sessions";

type FinishNotice = ReturnType<typeof finishedSessions>[number];

/**
 * Session list storage. Public join shaping (`publicSessions`) runs in the Worker
 * fetch handler so a deploy updates Storyteller joins even when this DO was kept
 * warm by the dashboard host socket under an older class body.
 */
export class SessionRegistryV2 implements DurableObject {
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

    if (request.method === "GET" && (url.pathname === "/list" || url.pathname === "/list-raw")) {
      const sessions = await this.read();
      return Response.json({ sessions, registryRev: 2, count: sessions.length });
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

    if (request.method === "POST" && url.pathname === "/update") {
      const body = (await request.json()) as { sessionId?: string; patch?: Partial<SessionRecord> };
      if (!body.sessionId || !body.patch || typeof body.patch !== "object") {
        return Response.json({ error: "Missing sessionId or patch" }, { status: 400 });
      }
      const before = await this.read();
      if (!before.some((session) => session.id === body.sessionId)) {
        return Response.json({ error: "Unknown session" }, { status: 404 });
      }
      const list = updateSession(before, body.sessionId, body.patch);
      await this.ctx.storage.put("sessions", list);
      const session = list.find((row) => row.id === body.sessionId) ?? null;
      return Response.json({ ok: true, session });
    }

    if (request.method === "GET" && url.pathname.startsWith("/session/")) {
      const sessionId = decodeURIComponent(url.pathname.slice("/session/".length));
      const session = (await this.read()).find((row) => row.id === sessionId) ?? null;
      if (!session) return Response.json({ error: "Unknown session" }, { status: 404 });
      return Response.json({ session });
    }

    if (request.method === "POST" && url.pathname === "/finish") {
      const body = (await request.json()) as {
        sessionId?: string;
        roomId?: string;
        finalTotal?: number | null;
        adjustedMargin?: number | null;
        notices?: NoticeDraft[];
      };
      if (!body.sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      const before = await this.read();
      const existing = before.find((session) => session.id === body.sessionId);
      if (!existing) return Response.json({ error: "Unknown session" }, { status: 404 });

      // Project-embedded decks resolve into Stake / Ongoing / Failure — they are not
      // "finished table-roll" sessions for the Dashboard apply queue.
      if (existing.kind === "project-launch") {
        if (normalizeProjectStage(existing.stage) !== "complications" ||
            (body.roomId && existing.deckRoomId && body.roomId !== existing.deckRoomId)) {
          return Response.json({ ok: true, session: existing });
        }
        const resolved = applyComplicationsFinish(existing, {
          complicationsTotal: body.finalTotal ?? null,
          adjustedMargin: body.adjustedMargin ?? null,
        });
        if (body.notices?.length) {
          const createdAt = Date.now();
          const notices = body.notices.flatMap((draft) => {
            const notice = createStorytellerNotice(existing, draft, before, createdAt);
            return notice ? [notice] : [];
          });
          resolved.storytellerNotices = [...(existing.storytellerNotices ?? []), ...notices];
        }
        const list = updateSession(before, body.sessionId, resolved);
        await this.ctx.storage.put("sessions", list);
        return Response.json({ ok: true, session: resolved });
      }

      const already = existing.status === "finished";
      const list = finishSession(before, body.sessionId, body.finalTotal ?? null);
      await this.ctx.storage.put("sessions", list);
      if (!already) {
        const notice = finishedSessions(list).find((session) => session.sessionId === body.sessionId);
        if (notice) this.broadcast(notice);
      }
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/add-storyteller-notice") {
      const body = await request.json() as { id: string; player: string; project: string; notice: string };
      const before = await this.read();
      const session = before.find((row) => row.id === body.project && row.kind === "project-launch");
      if (!session || session.charKey !== body.player) return Response.json({ error: "This notice needs the deck's project and player." }, { status: 404 });
      const notices = session.storytellerNotices ?? [];
      if (notices.some((notice) => notice.id === body.id)) return Response.json({ ok: true });
      const notice = createStorytellerNotice(session, { id: body.id, text: body.notice, literal: true }, before);
      if (!notice) return Response.json({ error: "Missing notice text." }, { status: 400 });
      await this.ctx.storage.put("sessions", updateSession(before, session.id, { storytellerNotices: [...notices, notice] }));
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/delete-storyteller-notice") {
      const body = await request.json() as { project: string; noticeId: string };
      const before = await this.read();
      const session = before.find((row) => row.id === body.project && row.kind === "project-launch");
      if (!session) return Response.json({ error: "Unknown project" }, { status: 404 });
      const notices = (session.storytellerNotices ?? []).filter((notice) => notice.id !== body.noticeId);
      await this.ctx.storage.put("sessions", updateSession(before, session.id, { storytellerNotices: notices }));
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/remove") {
      const body = (await request.json()) as { sessionId?: string };
      if (!body.sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      await this.ctx.storage.put("sessions", removeSession(await this.read(), body.sessionId));
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/replace-projects") {
      const body = (await request.json()) as { sessions?: SessionRecord[] };
      if (!Array.isArray(body.sessions)) {
        return Response.json({ error: "Missing sessions array" }, { status: 400 });
      }
      const list = replaceProjectSessions(await this.read(), body.sessions);
      await this.ctx.storage.put("sessions", list);
      return Response.json({ ok: true, count: body.sessions.length, total: list.length });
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
