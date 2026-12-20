import { replaceProjectSessions } from "./projectDebugFixtures";
import { patchProjectStake, withAutomaticLaunchStake } from "./projectStake";
import { createStorytellerNotice, type NoticeDraft } from "./storytellerNotices";
import type { QueuedEffect } from "../src/deck/engine/types";
import type { ChronicleSnapshot } from "../src/chronicleSnapshot";
import { resolveBroadcastSession } from "../src/deck/engine/broadcastText";
import { changeProjectDetails, projectTimingBroadcast } from "./projectEffectTiming";
import { DEBUG_PRESENT_DAY } from "./projectDebugFixtures";
import { pendingProjectBroadcastEvents, resolveRushPresentDay } from "./rushResolution";
import { readChronicle } from "./chronicleStore.js";
import {
  addSession,
  applyComplicationsFinish,
  CHARACTER_KEYS,
  CHARACTER_LABEL,
  coerceStakeMods,
  DEFAULT_SESSION_CODE,
  finishedSessions,
  finishSession,
  isCharacterKey,
  buildTtsCollectPayload,
  buildTtsSheetRemovePayload,
  isSheetMirrorLive,
  markOngoingForSheet,
  normalizeProjectStage,
  normalizeSession,
  pendingCollectSessions,
  pendingLaunchBroadcastSessions,
  removeSession,
  sessionOwnerLabel,
  stakeRequirementsMet,
  updateSession,
  wasSheetMirrorLive,
  type SessionRecord,
  type ProjectDate,
  type TableRollSubject,
  type TtsCollectPayload,
  type TtsSheetSyncNotice,
} from "./sessions";

type FinishNotice = ReturnType<typeof finishedSessions>[number];
type SheetSyncNotice = TtsSheetSyncNotice & { type: "project-sheet-sync" };
/** @deprecated Prefer project-sheet-sync; kept so older Dashboard sockets still see upserts. */
type CollectNotice = TtsCollectPayload & { type: "project-collect" };

function applyQueuedProjectEffects(
  sessions: SessionRecord[],
  queue: QueuedEffect[],
  actor: string,
  sourceId: string,
  presentDay?: ProjectDate | null,
  sessionNum?: number,
  actorKey?: string,
) {
  const changed = new Map<string, SessionRecord>();
  const finalQueue = queue.map((entry) => {
    let finalized = sessionNum !== undefined && entry.broadcastMsg
      ? { ...entry, broadcastMsg: resolveBroadcastSession(entry.broadcastMsg, sessionNum) } : entry;
    const data = entry.effectData;
    if (sessionNum !== undefined && entry.helper === "queueConditions" && data &&
        data.endsAtSession === undefined && typeof data.durationOffset === "number") {
      finalized = { ...finalized, effectData: {
        ...data,
        endsAtSession: sessionNum + data.durationOffset,
        description: typeof data.description === "string" ? resolveBroadcastSession(data.description, sessionNum) : data.description,
      } };
    }
    const effect = entry.postGame?.project;
    if (!effect) return finalized;
    const session = changed.get(effect.id) ?? sessions.find((row) => row.id === effect.id);
    if (!session?.draft || session.status !== "open") return { ...finalized, broadcastMsg: undefined };
    if (effect.op !== "addStake") {
      let draft = changeProjectDetails(session.draft, effect, presentDay);
      if ((effect.followUp === "rush" || effect.op === "unlockRush") && actorKey && isCharacterKey(actorKey)) {
        const unlocks = [...(draft.rushUnlocks ?? []).filter((row) => row.player !== actorKey), {
          player: actorKey,
          modifier: 0,
          source: "Crisis Management",
        }];
        draft = { ...draft, rushUnlocks: unlocks };
      }
      if (draft !== session.draft) {
        changed.set(session.id, { ...session, draft });
      } else if (effect.op === "stepUnit" && draft.incrementUnit === "days") {
        const notice = createStorytellerNotice(session, {
          id: `${sourceId}:${entry.id}:minimum-increment`,
          literal: true,
          text: `Breakthrough cannot reduce the Increment of '${draft.title}' below Days. Decide how to resolve ${actor}'s Complication.`,
        }, sessions);
        if (notice) changed.set(session.id, { ...session, storytellerNotices: [...(session.storytellerNotices ?? []), notice] });
      }
      return {
        ...finalized,
        broadcastMsg: projectTimingBroadcast(
          session.draft,
          draft,
          effect,
          actor,
          sessionOwnerLabel(session),
          finalized.broadcastMsg,
        ),
      };
    }
    if (normalizeProjectStage(session.stage) !== "complications") return { ...finalized, broadcastMsg: undefined };
    const draft = { ...session.draft, requiredStakeMods: coerceStakeMods(session.draft.requiredStakeMods) };
    const additions = coerceStakeMods(effect.additions);
    for (const key of CHARACTER_KEYS) {
      if (additions[key]) draft.requiredStakeMods[key] = (draft.requiredStakeMods[key] ?? 0) + additions[key];
    }
    if (draft.lateContributors) draft.lateContributors = {
      ...draft.lateContributors,
      pcContributors: draft.lateContributors.pcContributors.filter((key) => !draft.requiredStakeMods[key]),
    };
    changed.set(session.id, { ...session, draft });
    return finalized;
  });
  return { sessions: sessions.map((session) => changed.get(session.id) ?? session), queue: finalQueue };
}

/**
 * Session list storage. Public join shaping (`publicSessions`) runs in the Worker
 * fetch handler so a deploy updates Storyteller joins even when this DO was kept
 * warm by the dashboard host socket under an older class body.
 */
export class SessionRegistryV2 implements DurableObject {
  constructor(private readonly ctx: DurableObjectState, private readonly env: { SESSION_PINS?: KVNamespace; DECK_HELPERS?: string } = {}) {}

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

    if (request.method === "GET" && url.pathname === "/pending-collect") {
      return Response.json({
        sessions: pendingCollectSessions(await this.read(), await this.chroniclePresentDay(), {
          includeAcked: url.searchParams.get("all") === "1",
        }),
      });
    }

    if (request.method === "GET" && url.pathname === "/pending-broadcast") {
      const presentDay = resolveRushPresentDay(
        await this.chroniclePresentDay(),
        this.env.DECK_HELPERS === "true" ? DEBUG_PRESENT_DAY : null,
      );
      const list = await this.read();
      return Response.json({
        sessions: pendingLaunchBroadcastSessions(list, presentDay),
        events: pendingProjectBroadcastEvents(list, presentDay),
      });
    }

    if (request.method === "POST" && url.pathname === "/add") {
      const session = (await request.json()) as SessionRecord;
      const list = addSession(await this.read(), session);
      await this.ctx.storage.put("sessions", list);
      await this.emitSheetSyncForSession(null, list.find((row) => row.id === session.id) ?? null);
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/update") {
      const body = (await request.json()) as { sessionId?: string; patch?: Partial<SessionRecord> };
      if (!body.sessionId || !body.patch || typeof body.patch !== "object") {
        return Response.json({ error: "Missing sessionId or patch" }, { status: 400 });
      }
      const before = await this.read();
      const prior = before.find((session) => session.id === body.sessionId) ?? null;
      if (!prior) {
        return Response.json({ error: "Unknown session" }, { status: 404 });
      }
      const list = updateSession(before, body.sessionId, body.patch);
      await this.ctx.storage.put("sessions", list);
      const session = list.find((row) => row.id === body.sessionId) ?? null;
      await this.emitSheetSyncForSession(prior, session);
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
          if (!stakeRequirementsMet(session.draft, margin, isCharacterKey(session.charKey) ? session.charKey : undefined)) {
            return Response.json({ error: "Stake requirements are not met yet." }, { status: 400 });
          }
          Object.assign(session, markOngoingForSheet(), { deckBroadcastAcked: false });
        } else {
          if (!isCharacterKey(session.charKey)) {
            return Response.json({ error: "NPC projects use Storyteller Admin for stake edits." }, { status: 400 });
          }
          const result = patchProjectStake(session.draft, session.charKey, body.patch ?? {},
            body.canAddNpc === true, body.canEditOwnerExtra === true);
          if ("error" in result) return Response.json(result, { status: 400 });
          session.draft = result.draft;
        }
        const list = updateSession(before, session.id, session);
        await storage.put("sessions", list);
        if (body.launch) {
          await this.emitSheetSyncForSession(stored, list.find((row) => row.id === session.id) ?? null);
        }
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
        sessionNum?: number;
        presentDay?: ProjectDate;
      };
      if (!body.sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      const chronicle = (body.target?.rollType === "launch" || body.queue?.length) && this.env.SESSION_PINS
        ? await readChronicle(this.env, DEFAULT_SESSION_CODE).catch((error: unknown) => {
          console.warn("Could not read the current chronicle for Deck effects.", error);
          return null;
        }) as ChronicleSnapshot | null
        : null;
      const before = await this.read();
      const existing = before.find((session) => session.id === body.sessionId);
      if (!existing) return Response.json({ error: "Unknown session" }, { status: 404 });
      const storedQueue = existing.finalizedDeckQueue;
      if (storedQueue && storedQueue.roomId === body.roomId) {
        return Response.json({ ok: true, session: existing, queue: storedQueue.queue });
      }

      // Project-embedded decks resolve into Stake / Ongoing / Failure — they are not
      // "finished table-roll" sessions for the Dashboard apply queue.
      if (existing.kind === "project-launch") {
        if (normalizeProjectStage(existing.stage) !== "complications" ||
            (body.roomId && existing.deckRoomId && body.roomId !== existing.deckRoomId)) {
          return Response.json({ ok: true, session: existing });
        }
        const { sessions: updated, queue } = applyQueuedProjectEffects(before, body.queue ?? [],
          sessionOwnerLabel(existing), body.roomId ?? existing.id, chronicle?.presentDay ?? body.presentDay,
          body.sessionNum ?? chronicle?.sessionNum, existing.charKey);
        const current = updated.find((session) => session.id === existing.id) ?? existing;
        const resolved = applyComplicationsFinish(current, {
          complicationsTotal: body.finalTotal ?? null,
          adjustedMargin: body.adjustedMargin ?? null,
          target: body.target ?? null,
        });
        resolved.finalizedDeckQueue = { roomId: body.roomId, queue };
        resolved.deckBroadcastAcked = false;
        if (
          resolved.draft
          && resolved.stage === "stake"
          && resolved.subject.result === "Win"
          && isCharacterKey(resolved.charKey)
        ) {
          resolved.draft = withAutomaticLaunchStake(
            resolved.draft,
            resolved.charKey,
            resolved.subject.margin,
            chronicle?.advantages,
          );
        }
        if (body.target && body.roomId && queue.some((entry) => entry.effectData || entry.broadcastMsg)) {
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
          resolved.storytellerNotices = [...(resolved.storytellerNotices ?? []), ...notices];
        }
        const list = updateSession(updated, body.sessionId, resolved);
        await this.ctx.storage.put("sessions", list);
        const finished = finishedSessions(list).find((session) => session.roomId === body.roomId);
        if (finished) this.broadcast(finished);
        await this.emitSheetSyncForSession(existing, resolved);
        return Response.json({ ok: true, session: resolved, queue });
      }

      const already = existing.status === "finished";
      if (already) return Response.json({ ok: true });
      const { sessions: updated, queue } = applyQueuedProjectEffects(before, body.queue ?? [],
        sessionOwnerLabel(existing), body.roomId ?? existing.id, chronicle?.presentDay ?? body.presentDay,
        body.sessionNum ?? chronicle?.sessionNum, existing.charKey);
      const list = updateSession(finishSession(updated, body.sessionId, body.finalTotal ?? null), body.sessionId, {
        finalizedDeckQueue: { roomId: body.roomId, queue },
        deckBroadcastAcked: false,
      });
      await this.ctx.storage.put("sessions", list);
      const notice = finishedSessions(list).find((session) => session.sessionId === body.sessionId);
      if (notice) this.broadcast(notice);
      return Response.json({ ok: true, queue });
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

    if (request.method === "POST" && url.pathname === "/ack-collected") {
      const body = await request.json() as { sessionId?: string; revision?: string };
      const sessionId = body.sessionId;
      if (!sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      const before = await this.read();
      const session = before.find((row) => row.id === sessionId);
      if (!session || session.kind !== "project-launch") {
        return Response.json({ error: "Unknown project" }, { status: 404 });
      }
      // Companion remains lasting SoT — ack only records the mirror revision.
      const revision = typeof body.revision === "string" && body.revision
        ? body.revision
        : (buildTtsCollectPayload(normalizeSession(session))?.revision ?? session.ttsMirrorRevision);
      if (revision) {
        await this.ctx.storage.put(
          "sessions",
          updateSession(before, sessionId, { ttsMirrorRevision: revision }),
        );
      }
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/ack-broadcast") {
      const body = await request.json() as { sessionId?: string };
      const sessionId = body.sessionId;
      if (!sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      const before = await this.read();
      const session = before.find((row) => row.id === sessionId);
      if (!session || session.kind !== "project-launch") {
        return Response.json({ error: "Unknown project" }, { status: 404 });
      }
      await this.ctx.storage.put(
        "sessions",
        updateSession(before, sessionId, { deckBroadcastAcked: true }),
      );
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/remove") {
      const body = (await request.json()) as { sessionId?: string };
      if (!body.sessionId) return Response.json({ error: "Missing session" }, { status: 400 });
      const before = await this.read();
      const prior = before.find((row) => row.id === body.sessionId) ?? null;
      await this.ctx.storage.put("sessions", removeSession(before, body.sessionId));
      await this.emitSheetSyncForSession(prior, null);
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

  private async chroniclePresentDay(): Promise<ProjectDate | null> {
    if (!this.env.SESSION_PINS) return null;
    const chronicle = await readChronicle(this.env, DEFAULT_SESSION_CODE).catch(() => null) as
      | { presentDay?: ProjectDate }
      | null;
    return chronicle?.presentDay ?? null;
  }

  private broadcast(notice: FinishNotice) {
    this.sendHost({ type: "finished", ...notice });
  }

  private broadcastSheetSync(notice: TtsSheetSyncNotice) {
    this.sendHost({ type: "project-sheet-sync", ...notice } satisfies SheetSyncNotice);
    if (notice.action === "upsert") {
      this.sendHost({ type: "project-collect", ...notice } satisfies CollectNotice);
    }
  }

  private async emitSheetSyncForSession(
    before: SessionRecord | null,
    after: SessionRecord | null,
  ) {
    // Sheet mirrors start only after Dashboard Broadcast (deckBroadcastAcked).
    const presentDay = await this.chroniclePresentDay();
    const priorLive = wasSheetMirrorLive(before, presentDay);
    const next = after ? normalizeSession(after) : null;
    const nextLive = next ? isSheetMirrorLive(next, presentDay) : false;
    if (nextLive && next) {
      const upsert = buildTtsCollectPayload(next, presentDay);
      if (upsert) this.broadcastSheetSync(upsert);
      return;
    }
    if (priorLive && before) {
      this.broadcastSheetSync(buildTtsSheetRemovePayload(before.id));
    }
  }

  private sendHost(payload: object) {
    const message = JSON.stringify(payload);
    const sockets = typeof this.ctx.getWebSockets === "function" ? this.ctx.getWebSockets() : [];
    for (const socket of sockets) {
      try {
        socket.send(message);
      } catch {
        // A dropped dashboard socket is recovered by the next GET.
      }
    }
  }
}
