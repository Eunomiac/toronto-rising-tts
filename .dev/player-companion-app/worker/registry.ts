import { replaceProjectSessions } from "./projectDebugFixtures";
import { patchProjectStake } from "./projectStake";
import { createStorytellerNotice, type NoticeDraft } from "./storytellerNotices";
import type { QueuedEffect } from "../src/deck/engine/types";
import {
  addSession,
  applyComplicationsFinish,
  CHARACTER_KEYS,
  coerceStakeMods,
  finishedSessions,
  finishSession,
  normalizeProjectStage,
  normalizeSession,
  removeSession,
  stakeRequirementsMet,
  updateSession,
  type SessionRecord,
  type TableRollSubject,
} from "./sessions";

type FinishNotice = ReturnType<typeof finishedSessions>[number];

const INCREMENT_UNITS = ["days", "weeks", "fortnights", "months", "seasons", "years", "decades"] as const;

function applyQueuedProjectEffects(sessions: SessionRecord[], queue: QueuedEffect[]): SessionRecord[] {
  const changed = new Map<string, SessionRecord>();
  for (const entry of queue) {
    const effect = entry.postGame?.project;
    if (!effect) continue;
    const session = changed.get(effect.id) ?? sessions.find((row) => row.id === effect.id);
    if (!session?.draft || session.status !== "open") continue;
    const draft = { ...session.draft };
    switch (effect.op) {
      case "addStake": {
        if (normalizeProjectStage(session.stage) !== "complications") break;
        const additions = coerceStakeMods(effect.additions);
        draft.requiredStakeMods = coerceStakeMods(draft.requiredStakeMods);
        for (const key of CHARACTER_KEYS) {
          if (additions[key]) draft.requiredStakeMods[key] = (draft.requiredStakeMods[key] ?? 0) + additions[key];
        }
        if (draft.lateContributors) draft.lateContributors = {
          ...draft.lateContributors,
          pcContributors: draft.lateContributors.pcContributors.filter((key) => !draft.requiredStakeMods[key]),
        };
        break;
      }
      case "addDie": draft.projectDie += effect.amount ?? 0; break;
      case "halveDie": draft.projectDie = Math.floor(draft.projectDie / 2); break;
      case "stepUnit": {
        const position = draft.incrementUnit ? INCREMENT_UNITS.indexOf(draft.incrementUnit) : -1;
        if (position > 0) draft.incrementUnit = INCREMENT_UNITS[position - 1]!;
        break;
      }
      case "multiplyIncrement": draft.incrementNum *= effect.amount ?? 1; break;
      case "reduceScope":
      case "halveScope": {
        if (draft.scope == null) break;
        const next = effect.op === "reduceScope" ? draft.scope - 1 : Math.floor(draft.scope / 2);
        if (next >= 1) draft.scope = next;
        break;
      }
    }
    changed.set(session.id, { ...session, draft });
  }
  return sessions.map((session) => changed.get(session.id) ?? session);
}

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

    if (request.method === "POST" && url.pathname === "/stake") {
      const body = await request.json() as {
        sessionId: string; patch?: Record<string, unknown>; canAddNpc?: boolean; canEditOwnerExtra?: boolean; launch?: boolean;
      };
      return this.ctx.storage.transaction(async (storage) => {
        const before = await storage.get<SessionRecord[]>("sessions") ?? [];
        const stored = before.find((row) => row.id === body.sessionId);
        if (stored?.kind !== "project-launch") return Response.json({ error: "Unknown project." }, { status: 404 });
        const session = normalizeSession(stored);
        if (session.stage !== "stake" || session.status !== "open" || !session.draft) {
          return Response.json({ error: "This project is no longer accepting stakes." }, { status: 400 });
        }
        if (body.launch) {
          const margin = session.finalTotal ?? session.subject.margin;
          if (!stakeRequirementsMet(session.draft, margin, session.charKey)) {
            return Response.json({ error: "Stake requirements are not met yet." }, { status: 400 });
          }
          session.stage = "ongoing";
        } else {
          const result = patchProjectStake(session.draft, session.charKey, body.patch ?? {},
            body.canAddNpc === true, body.canEditOwnerExtra === true);
          if ("error" in result) return Response.json(result, { status: 400 });
          session.draft = result.draft;
        }
        await storage.put("sessions", updateSession(before, session.id, session));
        return Response.json({ session });
      });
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
        queue?: QueuedEffect[];
        target?: TableRollSubject;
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
        const updated = applyQueuedProjectEffects(before, body.queue ?? []);
        const current = updated.find((session) => session.id === existing.id) ?? existing;
        const resolved = applyComplicationsFinish(current, {
          complicationsTotal: body.finalTotal ?? null,
          adjustedMargin: body.adjustedMargin ?? null,
        });
        if (body.target && body.roomId && body.queue?.some((entry) => entry.effectData)) {
          resolved.awaitingDeckEffects = [...(existing.awaitingDeckEffects ?? []), {
            roomId: body.roomId, finalTotal: body.finalTotal ?? null, subject: body.target,
          }];
        }
        if (body.notices?.length) {
          const createdAt = Date.now();
          const notices = body.notices.flatMap((draft) => {
            const notice = createStorytellerNotice(existing, draft, before, createdAt);
            return notice ? [notice] : [];
          });
          resolved.storytellerNotices = [...(existing.storytellerNotices ?? []), ...notices];
        }
        const list = updateSession(updated, body.sessionId, resolved);
        await this.ctx.storage.put("sessions", list);
        const finished = finishedSessions(list).find((session) => session.roomId === body.roomId);
        if (finished) this.broadcast(finished);
        return Response.json({ ok: true, session: resolved });
      }

      const already = existing.status === "finished";
      if (already) return Response.json({ ok: true });
      const list = finishSession(applyQueuedProjectEffects(before, body.queue ?? []), body.sessionId, body.finalTotal ?? null);
      await this.ctx.storage.put("sessions", list);
      const notice = finishedSessions(list).find((session) => session.sessionId === body.sessionId);
      if (notice) this.broadcast(notice);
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

    if (request.method === "POST" && url.pathname === "/ack") {
      const { sessionId } = await request.json() as { sessionId: string };
      const before = await this.read();
      const project = before.find((row) => row.awaitingDeckEffects?.some((game) => game.roomId === sessionId));
      if (project) {
        const awaitingDeckEffects = project.awaitingDeckEffects?.filter((game) => game.roomId !== sessionId);
        await this.ctx.storage.put("sessions", updateSession(before, project.id, { awaitingDeckEffects }));
      } else if (before.some((row) => row.id === sessionId && row.kind === "table-roll")) {
        await this.ctx.storage.put("sessions", removeSession(before, sessionId));
      }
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
