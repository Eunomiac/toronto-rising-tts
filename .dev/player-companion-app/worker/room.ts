import { Server, type Connection, type ConnectionContext } from "partyserver";
import catalogJson from "../public/data/catalog.json";
import { answerPlayerPrompt, defer, emptyPlay, reconcileCardEffects, restoreDeckEffects, restoreQueuedStakeEffects, settleCardResolutions, undefer } from "../src/deck/engine/effects";
import { requireFlips } from "../src/deck/engine/instant";
import { recordDeckMove, type DeckMotionStep } from "../src/deck/engine/motionSteps";
import {
  confirmEnd,
  checkAutoEnd,
  checkCategories,
  createGame,
  discardCard,
  enhanceCard,
  ensureCardPublicIds,
  publicView,
  negateCard,
  refreshBoard,
  reveal,
  revalueCard,
  resolveClientCardId,
  totals,
  type PublicGameView,
} from "../src/deck/engine/game";
import type { CatalogCard, ClientRole, GameState, QueuedEffect, TargetRoll } from "../src/deck/engine/types";
import { loadDeckSheet } from "./deckSheet";
import { deckNoticeDrafts } from "./storytellerNotices";
import { CHARACTER_LABEL, normalizeProjectStage, type SessionRecord } from "./sessions";
import type { ClientMessage, DeckHelper, DeckHelperResult, GameIntent, ServerMessage } from "../src/deck/protocol";

const catalog = (catalogJson as { cards: CatalogCard[] }).cards;

export type RoomEnv = {
  GameRoom: DurableObjectNamespace<GameRoom>;
  SessionRegistry: DurableObjectNamespace;
  ASSETS: Fetcher;
  HOST_SECRET: string;
  PUBLIC_ORIGIN: string;
  SESSION_PINS?: KVNamespace;
  DECK_HELPERS?: string;
};

type RoomConnection = {
  role?: ClientRole;
  token?: string;
  helper?: { id: string; requiredFlips?: number; waitsForPrompt?: boolean; result?: DeckHelperResult };
};

type RoomMeta = {
  stToken: string;
  playerToken: string;
  observerToken: string;
  sessionId: string;
  createdAt: number;
  finishPending?: boolean;
};

export class GameRoom extends Server<RoomEnv> {
  static options = { hibernate: true };

  game: GameState | null = null;
  meta: RoomMeta | null = null;
  private finishPromise?: Promise<void>;

  async onStart() {
    const stored = await this.ctx.storage.get<{
      game: GameState;
      meta: RoomMeta;
    }>("room");
    if (stored) {
      this.game = stored.game;
      this.meta = stored.meta;
      if (this.game && !this.game.play) this.game.play = emptyPlay();
      if (this.game?.play && this.game.play.sequence === undefined) this.game.play.sequence = null;
      if (this.game && !this.game.projects) this.game.projects = [];
      if (this.game && !this.game.sheet) {
        this.game.sheet = await loadDeckSheet(
          this.env,
          "",
          this.game.target.playerLabel,
        );
        await this.persist();
      }
      if (this.game && [ensureCardPublicIds(this.game), restoreDeckEffects(this.game), restoreQueuedStakeEffects(this.game)].some(Boolean)) {
        await this.persist();
      }
    }
  }

  async persist() {
    if (!this.game || !this.meta) return;
    await this.ctx.storage.put("room", { game: this.game, meta: this.meta });
  }

  async onAlarm() {
    if (this.meta?.finishPending) {
      try {
        await this.notifyFinished();
        this.broadcastState();
      } catch (error) {
        console.error("Could not finish the deck's project.", error);
      }
    }
  }

  async onRequest(request: Request): Promise<Response> {
    if (request.method === "POST" && new URL(request.url).pathname.endsWith("/init")) {
      return this.handleInit(request);
    }
    if (request.method === "GET" && new URL(request.url).pathname.endsWith("/state")) {
      if (!this.game) return Response.json({ error: "Room not found" }, { status: 404 });
      return Response.json(publicView(this.game));
    }
    if (request.method === "GET" && new URL(request.url).pathname.endsWith("/host-meta")) {
      return this.handleHostMeta(request);
    }
    if (request.method === "GET" && new URL(request.url).pathname.endsWith("/host-result")) {
      if (!this.env.HOST_SECRET || request.headers.get("x-host-secret") !== this.env.HOST_SECRET) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!this.game) return Response.json({ error: "Room not found" }, { status: 404 });
      if (!this.game.ended) return Response.json({ error: "Game is still in progress" }, { status: 409 });
      if (this.meta?.finishPending) await this.notifyFinished();
      return Response.json({
        target: this.game.target,
        finalTotal: this.game.finalTotal,
        adjustedMargin: totals(this.game).adjustedMargin,
        effectsOnly: this.game.target.rollType === "launch" && this.meta?.sessionId !== this.name,
        queue: this.game.play.queue,
      });
    }
    return new Response("Not found", { status: 404 });
  }

  async handleHostMeta(request: Request): Promise<Response> {
    const secret = request.headers.get("x-host-secret") || "";
    if (!this.env.HOST_SECRET || secret !== this.env.HOST_SECRET) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!this.game || !this.meta) {
      return Response.json({ error: "Room not found" }, { status: 404 });
    }
    return Response.json({
      sessionId: this.meta.sessionId,
      stToken: this.meta.stToken,
      playerToken: this.meta.playerToken,
      observerToken: this.meta.observerToken,
      target: this.game.target,
      status: this.game.ended ? "finished" : "open",
      finalTotal: this.game.finalTotal,
    });
  }

  async handleInit(request: Request): Promise<Response> {
    const secret = request.headers.get("x-host-secret") || "";
    if (!this.env.HOST_SECRET || secret !== this.env.HOST_SECRET) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (this.game) {
      return Response.json({ error: "Room already initialized" }, { status: 409 });
    }
    const body = (await request.json()) as {
      target: TargetRoll;
      charKey?: string;
      stToken: string;
      playerToken: string;
      observerToken: string;
      sessionId: string;
    };
    const game = createGame(body.target, catalog, Math.random, this.name);
    const registry = this.env.SessionRegistry.get(this.env.SessionRegistry.idFromName("registry-v3"));
    const [sheet, response] = await Promise.all([
      loadDeckSheet(this.env, body.charKey || "", body.target.playerLabel),
      registry.fetch("https://registry/list"),
    ]);
    if (!response.ok) {
      return Response.json({ error: "Could not load the Project list." }, { status: 502 });
    }
    game.sheet = sheet;
    const { sessions } = await response.json() as { sessions: SessionRecord[] };
    game.projects = sessions.flatMap((session) => {
      const current = session.id === body.sessionId && body.target.rollType === "launch";
      if (session.kind !== "project-launch" || !session.draft ||
          (!current && normalizeProjectStage(session.stage) !== "ongoing")) return [];
      return [{
        id: session.id,
        title: session.draft.title,
        owner: CHARACTER_LABEL[session.charKey],
        ownerKey: session.charKey,
        die: session.draft.projectDie,
        dieMod: session.draft.projectDieModifier,
        incrementNum: session.draft.incrementNum,
        incrementUnit: session.draft.incrementUnit,
        scope: session.draft.scope,
        current,
      }];
    });
    if (this.game) return Response.json({ error: "Room already initialized" }, { status: 409 });
    this.game = game;
    this.meta = {
      stToken: body.stToken,
      playerToken: body.playerToken,
      observerToken: body.observerToken,
      sessionId: body.sessionId,
      createdAt: Date.now(),
    };
    await this.persist();
    return Response.json({ ok: true, view: publicView(game) });
  }

  async onConnect(conn: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    const role = (url.searchParams.get("role") || "") as ClientRole;
    const token = url.searchParams.get("token") || "";
    if (!this.game || !this.meta) {
      this.send(conn, { type: "error", message: "This game room does not exist." });
      conn.close(4004, "missing");
      return;
    }
    if (!this.authorize(role, token)) {
      this.send(conn, { type: "error", message: "Invalid join link for this room." });
      conn.close(4003, "forbidden");
      return;
    }
    conn.setState({ role, token });
    this.pushState(conn);
  }

  notifyFinished(): Promise<void> {
    if (!this.meta?.finishPending) return Promise.resolve();
    return this.finishPromise ??= this.finalizeResults().finally(() => { this.finishPromise = undefined; });
  }

  private async finalizeResults() {
    if (!this.game?.ended || !this.meta?.sessionId || !this.env.SessionRegistry || !this.env.HOST_SECRET) return;
    const id = this.env.SessionRegistry.idFromName("registry-v3");
    const stub = this.env.SessionRegistry.get(id);
    const t = totals(this.game);
    try {
      const response = await stub.fetch(new Request("https://registry/finish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-host-secret": this.env.HOST_SECRET,
        },
        body: JSON.stringify({
          sessionId: this.meta.sessionId,
          roomId: this.name,
          finalTotal: this.game.finalTotal,
          target: this.game.target,
          adjustedMargin: t.adjustedMargin,
          sessionNum: this.game.sheet?.sessionNum,
          presentDay: this.game.sheet?.presentDay,
          queue: this.game.play?.queue || [],
          notices: deckNoticeDrafts(this.game),
        }),
      }));
      if (!response.ok && response.status !== 404) throw new Error(`Project finish returned ${response.status}.`);
      if (response.ok) {
        const { queue } = await response.json() as { queue?: QueuedEffect[] };
        if (queue) this.game.play.queue = queue;
      }
      this.meta.finishPending = false;
      await this.persist();
    } catch (error) {
      await this.ctx.storage.setAlarm(Date.now() + 5000);
      throw error;
    }
  }

  authorize(role: ClientRole, token: string): boolean {
    if (!this.meta) return false;
    if (role === "storyteller") return token === this.meta.stToken;
    if (role === "player") return token === this.meta.playerToken;
    if (role === "observer") return token === this.meta.observerToken;
    return false;
  }

  send(conn: Connection, msg: ServerMessage) {
    conn.send(JSON.stringify(msg));
  }

  broadcastState(steps?: DeckMotionStep[]) {
    for (const conn of this.getConnections()) {
      this.pushState(conn, steps);
    }
  }

  pushState(conn: Connection, steps?: DeckMotionStep[]) {
    if (!this.game) return;
    const state = conn.state as RoomConnection | null;
    const role = state?.role;
    if (!role) return;
    const view = publicView(this.game);
    const sessionId = this.meta?.sessionId;
    const msg: ServerMessage = this.game.ended
      ? { type: "ended", view, sessionId, steps }
      : { type: "state", view, role, sessionId, steps };
    this.send(conn, msg);
    const helper = state.helper;
    if (!helper) return;
    const game = this.game;
    const completed = game.play.completedFlipRequest;
    if (helper.waitsForPrompt) {
      const answer = game.play.helperPrompt?.id === helper.id ? game.play.helperPrompt.answer : undefined;
      if (answer === undefined && !game.ended) return;
      conn.setState({ role, token: state.token });
      this.send(conn, answer === undefined
        ? { type: "deck-helper-result", id: helper.id, error: "The game ended before the prompt was answered." }
        : { type: "deck-helper-result", id: helper.id, result: answer });
      return;
    }
    if (helper.requiredFlips !== undefined && completed?.id !== helper.id && !game.ended) return;
    if (helper.requiredFlips === undefined && !game.ended && (game.play.prompt || game.play.sequence)) return;
    conn.setState({ role, token: state.token });
    const cards = completed?.id === helper.id ? completed.cards : null;
    if (cards && helper.requiredFlips !== cards.length) {
      this.send(conn, { type: "deck-helper-result", id: helper.id, error: "The deck could not supply every requested flip." });
      return;
    }
    this.send(conn, {
      type: "deck-helper-result", id: helper.id,
      result: helper.requiredFlips === undefined ? helper.result : cards,
    });
  }

  async onMessage(conn: Connection, message: string | ArrayBuffer) {
    if (typeof message !== "string" || !this.game || !this.meta) return;
    let parsed: ClientMessage;
    try {
      parsed = JSON.parse(message) as ClientMessage;
    } catch {
      this.send(conn, { type: "error", message: "Bad message" });
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    const state = conn.state as RoomConnection | null;
    if (!state?.role || !this.authorize(state.role, state.token || "")) {
      this.send(conn, { type: "error", message: "Not authorized" });
      return;
    }
    if (parsed.type !== "intent" && parsed.type !== "deck-helper") return;
    try {
      const wasEnded = this.game.ended;
      let steps: DeckMotionStep[];
      if (parsed.type === "deck-helper") {
        if (this.env.DECK_HELPERS !== "true" || state.role !== "player") throw new Error("Deck helpers are available on the local player room.");
        if (typeof parsed.id !== "string" || parsed.id.length > 80 || !parsed.helper) throw new Error("Invalid deck helper request.");
        if (state.helper) throw new Error("A deck helper is already in progress.");
        const move = recordDeckMove(this.game, () => this.applyDeckHelper(parsed.id, parsed.helper));
        const result = await move.result;
        steps = move.steps;
        const requiredFlips = parsed.helper.name === "RequireFlips" ? parsed.helper.count : undefined;
        conn.setState({ ...state, helper: {
          id: parsed.id, requiredFlips, waitsForPrompt: parsed.helper.name === "PromptPlayerModal", result,
        } });
      } else {
        steps = recordDeckMove(this.game, () => this.applyIntent(state.role!, parsed.intent)).steps;
      }
      if (this.game.ended && !wasEnded) this.meta.finishPending = true;
      await this.persist();
      // Resolve the project (or finish the table-roll) before clients see `ended`,
      // so a Stop → dashboard handoff loads the updated stage on first fetch.
      if (this.meta.finishPending) await this.notifyFinished();
      this.broadcastState(steps.length ? steps : undefined);
    } catch (err) {
      if (parsed.type === "deck-helper") {
        this.send(conn, { type: "deck-helper-result", id: parsed.id, error: err instanceof Error ? err.message : "Deck helper failed" });
        return;
      }
      this.send(conn, {
        type: "error",
        message: err instanceof Error ? err.message : "Action failed",
      });
    }
  }

  async applyDeckHelper(id: string, helper: DeckHelper): Promise<DeckHelperResult | undefined> {
    const g = this.game!;
    if (helper.name === "CreateStorytellerNotice") {
      if (!this.meta || helper.project !== this.meta.sessionId ||
          typeof helper.player !== "string" || typeof helper.notice !== "string" ||
          !helper.notice.trim() || helper.notice.length > 4000) {
        throw new Error("Provide the player, the current game's project ID, and notice text.");
      }
      const registry = this.env.SessionRegistry.get(this.env.SessionRegistry.idFromName("registry-v3"));
      const response = await registry.fetch("https://registry/add-storyteller-notice", {
        method: "POST",
        body: JSON.stringify({ id: `${g.id}:helper:${id}`, player: helper.player, project: helper.project, notice: helper.notice }),
      });
      if (!response.ok) {
        const body = await response.json() as { error?: string };
        throw new Error(body.error || "Could not register the Storyteller notice.");
      }
      return;
    }
    if (helper.name === "CheckAutoEnd") return checkAutoEnd(g, helper.isForcing === true);
    if (g.ended) {
      if (helper.name === "RequireFlips") return null;
      if (helper.name === "RefreshBoard") return false;
      throw new Error("This game has already ended.");
    }
    if (g.play.sequence || g.play.prompt) throw new Error("Finish the active card resolution first.");
    if (helper.name === "PromptPlayerModal") {
      const { prompt, inputType, selectOptions, selectCount = 1 } = helper;
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000 ||
          (inputType !== "text" && inputType !== "buttons")) {
        throw new Error("Provide a prompt and either text or buttons as its input type.");
      }
      const buttons = inputType === "buttons";
      if (buttons && (!Array.isArray(selectOptions) || !Number.isInteger(selectCount) ||
          selectCount < 1 || selectCount > selectOptions.length ||
          selectOptions.some((option) => typeof option !== "string" || !option.trim() || /[\r\n]/.test(option) || option !== option.trim()) ||
          new Set(selectOptions).size !== selectOptions.length)) {
        throw new Error("Provide distinct nonempty options and a selection count that fits the list.");
      }
      g.play.helperPrompt = { id };
      g.play.prompt = {
        id, cardId: g.last ? g.cards[g.last]?.publicId || "" : "",
        text: prompt, input: buttons ? "select" : "text", selectCount: buttons ? selectCount : 1,
        options: buttons ? (selectOptions ?? []).map((value) => ({ id: value, label: value })) : [],
        purpose: "helper", tokens: [],
      };
      return;
    }
    if (helper.name === "Defer") {
      defer(g);
      return;
    }
    if (helper.name === "Undefer") {
      undefer(g, catalog);
      return;
    }
    if (helper.name === "CheckCategories") {
      checkCategories(g);
      checkAutoEnd(g);
      return;
    }
    if (helper.name === "RefreshBoard") {
      if (helper.minFaceDown !== undefined && (!Number.isSafeInteger(helper.minFaceDown) || helper.minFaceDown < 0)) {
        throw new Error("The minimum face-down count must be a nonnegative integer.");
      }
      return refreshBoard(g, helper.reshuffle === true, helper.minFaceDown) &&
        (helper.minFaceDown ? true : checkAutoEnd(g));
    }
    if (helper.name === "RequireFlips") {
      if (!Number.isSafeInteger(helper.count) || helper.count < 0) throw new Error("The flip count must be a nonnegative integer.");
      if (helper.count === 0) {
        g.play.completedFlipRequest = { id, cards: [] };
        return;
      }
      requireFlips(g, {
        kind: "watch", sourceId: "", requestId: id, mode: "collect", defer: false,
        need: helper.count, seen: [], discardCount: 0, enhanceKept: false,
        revalueKept: null, alsoRandomEnhance: false,
      }, Math.random);
      return;
    }
    if (helper.name === "ReconcileCardEffects") {
      const cardId = resolveClientCardId(g, helper.cardId);
      if (!cardId || !g.cards[cardId]?.up) throw new Error("Choose a known face-up card.");
      reconcileCardEffects(g, cardId, catalog);
    } else if ("slot" in helper) {
      const cardId = Number.isInteger(helper.slot) && g.slots[helper.slot];
      if (!cardId || !g.cards[cardId]?.up) throw new Error("Choose a face-up slot.");
      switch (helper.name) {
        case "RevalueCard":
          revalueCard(g, cardId, helper.value);
          break;
        case "EnhanceCard":
          enhanceCard(g, cardId, helper.isReversing === true);
          break;
        case "NegateCard":
          negateCard(g, cardId, helper.isReversing === true);
          break;
        case "DiscardCard":
          discardCard(g, cardId);
          break;
      }
    } else throw new Error("Unknown deck helper.");
    settleCardResolutions(g, catalog, Math.random);
  }

  applyIntent(role: ClientRole, intent: GameIntent) {
    const g = this.game!;
    if (g.ended && intent.op !== "confirmEnd" && intent.op !== "stop") {
      throw new Error("This game has already ended.");
    }

    if (role === "observer") {
      throw new Error("Watchers cannot play.");
    }
    // Player owns the deck end-to-end. Storyteller cannot seize or mutate play.
    if (role !== "player") {
      throw new Error("Only the seated player can play this deck.");
    }
    const playerAllowed = new Set(["flip", "stop", "confirmEnd", "answer"]);
    if (!playerAllowed.has(intent.op)) {
      throw new Error("That action is not available.");
    }

    switch (intent.op) {
      case "flip": {
        if (g.play?.locks.flip) throw new Error("Card flips are locked right now.");
        if (g.play?.prompt) throw new Error("Answer the prompt before flipping another card.");
        if (g.mode !== "stop") throw new Error("Cannot flip right now.");
        const result = reveal(g, intent.cardId, g.catalog ?? catalog);
        if (!result.ok) throw new Error("That card cannot be flipped.");
        break;
      }
      case "stop":
      case "confirmEnd":
        if (g.play?.locks.endGame || g.play?.prompt) throw new Error("Ending the game is locked right now.");
        confirmEnd(g);
        break;
      case "answer":
        if (!g.play?.prompt) throw new Error("There is no prompt to answer.");
        if (!answerPlayerPrompt(g, intent.text)) throw new Error("Choose the required options from this prompt.");
        break;
      default:
        throw new Error("Unknown action");
    }
  }
}

export type { PublicGameView };
