import type { BoardStep, CatalogCard, GameState, WatchStep } from "./types";
import { checkAutoEnd, currentCardValue, discardCard, faceDownCount, publicCard, refreshBoard, type Rng } from "./game";
import { applyCardContribution, cardEffects, reconcileCardEffects, registerQueued } from "./effects";

function play(g: GameState) {
  return g.play;
}

function autoOf(catalog: CatalogCard[], index: number) {
  return catalog.find((card) => card.index === index)?.automation;
}

function faceUpIds(g: GameState): string[] {
  const ids: string[] = [];
  for (let i = 1; i <= 14; i++) {
    const id = g.slots[i];
    if (id && g.cards[id]?.up) ids.push(id);
  }
  return ids;
}

function publicId(g: GameState, id: string): string {
  return g.cards[id]?.publicId || id;
}

function bullets(text: string): string[] {
  return text
    .split("•")
    .map((part) => part.trim())
    .filter(Boolean);
}

function planWatch(
  base: string,
  enhanced: string,
  isEnhanced: boolean,
): Omit<WatchStep, "kind" | "sourceId" | "seen"> | null {
  const lines = bullets(base);
  if (!lines.some((line) => /LOCK UNTIL RESOLVED|flips their next card|has flipped|next two cards/i.test(line))) {
    return null;
  }
  let need = 0;
  let mode: WatchStep["mode"] = "enhance";
  let discardCount = 1;
  for (const line of lines) {
    if (/flips their next card/i.test(line)) need = Math.max(need, 1);
    if (/next two cards/i.test(line)) need = Math.max(need, 2);
    if (/flipped two/i.test(line)) need = Math.max(need, 2);
    if (/flipped three/i.test(line)) need = Math.max(need, 3);
    if (/option to discard/i.test(line)) mode = "discardOrKeep";
    if (/discard one of them/i.test(line)) {
      mode = "discard";
      discardCount = 1;
    }
    if (/discard two of them/i.test(line)) {
      mode = "discard";
      discardCount = 2;
    }
    if (/enhance the flipped card/i.test(line)) mode = "enhance";
    if (/values of the next .* to zero/i.test(line)) mode = "zero";
  }
  if (need === 0) return null;
  const extra = `${base}\n${isEnhanced ? enhanced : ""}`;
  return {
      defer: /DEFER UNTIL RESOLVED/i.test(base),
      need,
      mode,
      discardCount,
      enhanceKept: /chose to keep the card, Enhance|Enhance the card they keep|Enhance the first/i.test(extra),
      revalueKept: /value of the kept card to 0/i.test(enhanced) && isEnhanced ? 0 : null,
      alsoRandomEnhance: /Randomly select another face-up, unenhanced/i.test(isEnhanced ? enhanced : ""),
  };
}

function finishWatch(g: GameState, step: WatchStep, catalog: CatalogCard[], rng: Rng) {
  if (g.ended) return;
  const state = play(g);
  state.locks.endGame = false;
  state.locks.flip = false;
  state.sequence = null;
  state.spotlight = [];
  if (step.requestId) state.completedFlipRequest = { id: step.requestId, cards: step.cards ?? [] };
  const pending = [];
  if (step.defer) {
    pending.push(...step.seen.map((cardId) => ({ cardId })));
  }
  if (!step.continuation && g.cards[step.sourceId]?.enhanced &&
      hasEnhancedWatch(g, step.sourceId, catalog)) {
    pending.push({ cardId: step.sourceId, enhancedWatch: true });
  }
  (state.pendingResolutions ??= []).unshift(...pending);
  refreshBoard(g, false, 0, rng);
}

/** Durable continuation for an awaited sequence of confirmed player flips. */
export function requireFlips(g: GameState, step: WatchStep, rng: Rng) {
  if (g.ended) return false;
  const state = play(g);
  state.sequence = step;
  state.locks.endGame = true;
  if (!refreshBoard(g, false, step.need - step.seen.length, rng)) return false;
  // A depleted deck can leave a short request. Complete the choices that are possible.
  step.need = Math.min(step.need, step.seen.length + faceDownCount(g));
  if (step.need > step.seen.length) return true;
  finishWatch(g, step, g.catalog ?? [], rng);
  return false;
}

function hasEnhancedWatch(g: GameState, cardId: string, catalog: CatalogCard[]) {
  const enhanced = autoOf(catalog, g.cards[cardId]?.index ?? -1)?.enhancedImmediate ?? "";
  return /prompt them to discard one of them/i.test(enhanced) && /flipped two Complications/i.test(enhanced);
}

export function startEnhancedWatch(g: GameState, sourceId: string, rng: Rng) {
  const source = g.cards[sourceId];
  if (!source?.enhanced || source.zone !== "slot" || source.negated) return;
  requireFlips(g, {
    kind: "watch", sourceId, defer: true, need: 2, seen: [], mode: "discard", discardCount: 1,
    enhanceKept: true, revalueKept: null, alsoRandomEnhance: false, continuation: true,
  }, rng);
}

function openWatchPrompt(g: GameState, step: WatchStep) {
  const state = play(g);
  state.locks.flip = true;
  state.spotlight = step.seen.map((id) => publicId(g, id));
  if (step.mode === "discardOrKeep") {
    const seenId = step.seen[0];
    const card = seenId ? g.cards[seenId] : undefined;
    state.prompt = {
      cardId: publicId(g, step.sourceId),
      text: `Discard ${card?.name || "this card"}?`,
      options: [
        { id: "discard", label: "Discard" },
        { id: "keep", label: "Keep" },
      ],
      selectCount: 1,
      input: "choice",
      purpose: "watch",
      tokens: [],
    };
    return;
  }
  const discard = step.mode === "discard";
  const selectCount = discard ? Math.min(step.discardCount, step.seen.length - 1) : 1;
  state.prompt = {
    cardId: publicId(g, step.sourceId),
    text: discard ? "Choose which cards to discard." : "Choose a card.",
    options: step.seen.map((id) => ({ id: publicId(g, id), label: g.cards[id]?.name || id })),
    selectCount: Math.max(1, selectCount),
    input: "select",
    purpose: "watch",
    tokens: [],
  };
}

function noteWatch(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng): boolean {
  const state = play(g);
  const step = state.sequence;
  if (!step || step.kind !== "watch") return false;
  if (cardId === step.sourceId) return false;
  const card = g.cards[cardId];
  if (!card) return false;
  if (step.requestId) {
    const slot = Object.keys(g.slots).find((key) => g.slots[Number(key)] === cardId);
    const snapshot = slot && publicCard(g, Number(slot));
    if (snapshot) (step.cards ??= []).push(snapshot);
  }
  if (step.defer) (state.deferredCards ??= []).push(cardId);
  if (step.mode === "zero") {
    applyCardContribution(g, step.sourceId, cardId, { value: 0, revalued: true }, "base");
  }
  if (step.mode === "enhance") applyCardContribution(g, step.sourceId, cardId, { enhanced: true }, "base");
  step.seen.push(cardId);
  if (step.seen.length < step.need) return step.defer;
  if (step.mode === "collect") {
    finishWatch(g, step, catalog, rng);
    return false;
  }
  if (step.mode === "discard" || step.mode === "discardOrKeep") {
    if (step.mode === "discard" && step.seen.length < 2) {
      finishWatch(g, step, catalog, rng);
      return true;
    }
    openWatchPrompt(g, step);
    return true;
  }
  const first = step.seen[0];
  cardEffects(g, step.sourceId).baseTargets = [...step.seen];
  if (step.mode === "zero" && step.enhanceKept && first) {
    applyCardContribution(g, step.sourceId, first, { enhanced: true }, "enhanced");
    (state.pendingResolutions ??= []).push({ cardId: first, reconcileOnly: true });
  }
  if (step.alsoRandomEnhance) enhanceRandomOther(g, [step.sourceId, ...step.seen], catalog, rng);
  const defer = step.defer;
  finishWatch(g, step, catalog, rng);
  return defer;
}

function enhanceRandomOther(g: GameState, skip: string[], catalog: CatalogCard[], rng: Rng) {
  const pool = faceUpIds(g).filter((id) => !skip.includes(id) && g.cards[id] && !g.cards[id].enhanced && !g.cards[id].negated);
  if (!pool.length) return;
  const id = pool[Math.floor(rng() * pool.length)];
  const chosen = id ? g.cards[id] : undefined;
  if (!id || !chosen) return;
  applyCardContribution(g, skip[0]!, id, { enhanced: true });
  if (g.play.sequence || g.play.prompt) (g.play.pendingResolutions ??= []).push({ cardId: id, reconcileOnly: true });
  else reconcileCardEffects(g, id, catalog, rng);
}

export function answerWatch(g: GameState, answer: string, catalog: CatalogCard[], rng: Rng): boolean {
  const state = play(g);
  const step = state.sequence;
  if (!step || step.kind !== "watch") return false;
  const chosen = answer.split("\n").map((part) => part.trim()).filter(Boolean);
  const targets = new Set(chosen);
  if (step.mode === "discardOrKeep" && !["discard", "keep"].includes(chosen[0] ?? "")) return false;
  if (step.mode === "discard" && (targets.size !== state.prompt?.selectCount ||
      [...targets].some((id) => !step.seen.some((seen) => publicId(g, seen) === id || seen === id)))) return false;
  state.prompt = null;
  const kept: string[] = [];
  const base = autoOf(catalog, g.cards[step.sourceId]?.index ?? -1)?.baseImmediate ?? "";
  const enhancementVersion = !step.continuation && /enhance the card they keep/i.test(base) ? "base" : "enhanced";
  if (step.mode === "discardOrKeep") {
    const id = step.seen[0];
    if (chosen[0] === "discard" && id) discardCard(g, id, rng);
    else if (id && g.cards[id]) {
      kept.push(id);
      if (step.enhanceKept) applyCardContribution(g, step.sourceId, id, { enhanced: true }, enhancementVersion);
      if (step.revalueKept != null) {
        applyCardContribution(g, step.sourceId, id, { value: step.revalueKept, revalued: true }, "enhanced");
      }
    }
  } else {
    const drop = new Set(chosen);
    for (const id of step.seen) {
      const pub = publicId(g, id);
      if (drop.has(pub) || drop.has(id)) {
        discardCard(g, id, rng);
        continue;
      }
      if (!g.cards[id]) continue;
      kept.push(id);
      if (step.enhanceKept) applyCardContribution(g, step.sourceId, id, { enhanced: true }, enhancementVersion);
      if (step.revalueKept != null) {
        applyCardContribution(g, step.sourceId, id, { value: step.revalueKept, revalued: true }, "enhanced");
      }
    }
  }
  const entry = cardEffects(g, step.sourceId);
  if (step.continuation) entry.enhancedTargets = kept;
  else entry.baseTargets = kept;
  finishWatch(g, step, catalog, rng);
  return true;
}

function startWatch(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng, base: string, enhanced: string): boolean {
  const card = g.cards[cardId];
  const planned = planWatch(base, enhanced, Boolean(card?.enhanced));
  if (!planned || !card) return false;
  requireFlips(g, { kind: "watch", sourceId: cardId, seen: [], ...planned }, rng);
  return true;
}

function queuedFaceUp(g: GameState): string[] {
  const queued = new Set((g.play?.queue || []).filter((item) => !item.styles.includes("negated")).map((item) => item.id));
  return faceUpIds(g).filter((id) => {
    const pub = g.cards[id]?.publicId;
    return (pub != null && queued.has(pub)) || queued.has(id);
  });
}

function openBoardPrompt(g: GameState, step: BoardStep, ids: string[], text: string) {
  const state = play(g);
  state.locks.flip = true;
  state.spotlight = ids.map((id) => publicId(g, id));
  state.prompt = {
    cardId: publicId(g, step.sourceId),
    text,
    options: ids.map((id) => ({ id: publicId(g, id), label: g.cards[id]?.name || id })),
    selectCount: 1,
    input: "select",
    purpose: "board",
    tokens: [],
    error: ids.length ? undefined : "There is no card to choose.",
  };
}

function startBoard(g: GameState, cardId: string, base: string, helpers: string[]): boolean {
  const state = play(g);
  state.locks.endGame = /End Game/i.test(base);
  state.locks.flip = /Player Can Flip Cards/i.test(base);
  const step: BoardStep = {
    kind: "board",
    sourceId: cardId,
    phase: helpers.includes("resolveAgain") ? "again" : "negate",
    enhanceChosen: helpers.includes("enhanceCard"),
    extraRandom: helpers.includes("selectRandom"),
    chosenId: null,
  };
  state.sequence = step;
  if (step.phase === "again") {
    const ids = faceUpIds(g).filter((id) => id !== cardId);
    if (!ids.length) {
      releaseBoard(g);
      return true;
    }
    openBoardPrompt(g, step, ids, "Choose a card. Its effect is resolved again.");
    return true;
  }
  const ids = [...new Set([...queuedFaceUp(g), cardId])];
  openBoardPrompt(g, step, ids, "Choose a card to negate.");
  return true;
}

export function answerBoard(g: GameState, answer: string, catalog: CatalogCard[], rng: Rng): boolean {
  const state = play(g);
  const step = state.sequence;
  if (!step || step.kind !== "board") return false;
  const picked = answer.split("\n")[0]?.trim();
  const id = faceUpIds(g).find((cardId) => publicId(g, cardId) === picked || cardId === picked) || null;
  state.prompt = null;
  state.spotlight = [];
  if (step.phase === "again") {
    if (id) {
      step.chosenId = id;
      releaseBoard(g);
      cardEffects(g, step.sourceId).baseTargets = [id];
      if (step.enhanceChosen && g.cards[id] && g.cards[step.sourceId]?.enhanced) {
        applyCardContribution(g, step.sourceId, id, { enhanced: true }, "enhanced");
      }
      const held = beginInstant(g, id, catalog, rng);
      if (!held) registerQueued(g, id, catalog);
      const again = g.play.queue.find((item) => item.id === publicId(g, id));
      if (again) g.play.queue.push({ ...again, styles: [...again.styles, "duplicateEffect"] });
    } else releaseBoard(g);
    return true;
  }
  if (step.phase === "negate") {
    if (id && g.cards[id]) {
      if (id === step.sourceId) g.cards[id].negated = true;
      else applyCardContribution(g, step.sourceId, id, { negated: true }, "base");
      reconcileCardEffects(g, id, catalog, rng);
    }
    if (id === step.sourceId) {
      releaseBoard(g);
      return true;
    }
    const source = g.cards[step.sourceId];
    const floor = source ? currentCardValue(g, source) : 0;
    const zeros = faceUpIds(g).filter((cardId) => {
      const card = g.cards[cardId];
      return card && currentCardValue(g, card) >= floor;
    });
    if (helpersOf(g, step.sourceId, catalog).includes("revalueCard") && zeros.length) {
      step.phase = "zero";
      openBoardPrompt(g, step, zeros, "Choose a card. Its value becomes zero.");
      return true;
    }
    if (step.extraRandom) enhanceRandomOther(g, [step.sourceId], catalog, rng);
    releaseBoard(g);
    return true;
  }
  if (id && g.cards[id]) {
    applyCardContribution(g, step.sourceId, id, { value: 0, revalued: true }, "base");
    step.chosenId = id;
    cardEffects(g, step.sourceId).baseTargets = [id];
    if (step.enhanceChosen && g.cards[step.sourceId]?.enhanced) {
      applyCardContribution(g, step.sourceId, id, { enhanced: true }, "enhanced");
      (state.pendingResolutions ??= []).push({ cardId: id, reconcileOnly: true });
    }
  }
  if (state.sequence === step) releaseBoard(g);
  return true;
}

function helpersOf(g: GameState, id: string, catalog: CatalogCard[]): string[] {
  return autoOf(catalog, g.cards[id]?.index ?? -1)?.helpers || [];
}

function releaseBoard(g: GameState) {
  const state = play(g);
  state.locks.endGame = false;
  state.locks.flip = false;
  state.sequence = null;
  state.spotlight = [];
  state.prompt = null;
}

function applyRockyStart(g: GameState, cardId: string, rng: Rng) {
  const card = g.cards[cardId];
  if (!card) return;
  if (faceUpIds(g).length > 1) {
    discardCard(g, cardId, rng);
    return;
  }
  if (card.enhanced) {
    applyCardContribution(g, cardId, cardId, { value: -4, revalued: true }, "enhanced");
  }
}

function applyTunnelVision(g: GameState, cardId: string, rng: Rng, reroll = false) {
  const ups = faceUpIds(g);
  if (!ups.length) return;
  const enhanced = g.cards[cardId]?.enhanced;
  const effect = cardEffects(g, cardId);
  const key = enhanced ? "enhancedTargets" : "baseTargets";
  const value = (id: string) => g.cards[id] ? currentCardValue(g, g.cards[id]!) : 0;
  const highest = Math.max(...ups.map(value));
  const pool = enhanced ? ups.filter((id) => value(id) === highest) : ups;
  const id = (!reroll && effect[key]?.[0]) || pool[Math.floor(rng() * pool.length)];
  if (!id || g.cards[id]?.zone !== "slot") return;
  effect[key] = [id];
  if (g.cards[id]?.value !== 0) applyCardContribution(g, cardId, id, { value: 0, revalued: true });
}

export function applyEffectVersion(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  const card = g.cards[cardId];
  if (!card) return false;
  const auto = autoOf(catalog, card.index);
  if (!auto?.isImmediate) return false;
  const helpers = auto.helpers;
  const effect = cardEffects(g, cardId);
  if (helpers.includes("capMargin") && card.enhanced && /immediately end/i.test(auto.enhancedImmediate)) {
    checkAutoEnd(g, true);
    return true;
  }
  if (helpers.includes("selectRandom") && helpers.includes("revalueCard") && !helpers.includes("promptFaceUp")) {
    applyTunnelVision(g, cardId, rng);
    return true;
  }
  if (card.enhanced && hasEnhancedWatch(g, cardId, catalog) && !effect.enhancedTargets) {
    (play(g).pendingResolutions ??= []).push({ cardId, enhancedWatch: true });
  }
  if (card.enhanced && !effect.contributions?.some((change) => change.version === "enhanced")) {
    if (helpers.includes("discardCard") && !helpers.includes("promptOnFlip") && !helpers.includes("lock")) {
      applyCardContribution(g, cardId, cardId, { value: -4, revalued: true }, "enhanced");
    }
    for (const target of effect.baseTargets ?? []) {
      const other = g.cards[target];
      if (!other || other.zone !== "slot") continue;
      if (/value of the kept card to 0/i.test(auto.enhancedImmediate)) {
        applyCardContribution(g, cardId, target, { value: 0, revalued: true }, "enhanced");
      }
      if (/enhance (it|the first|the chosen|the card whose)/i.test(auto.enhancedImmediate)) {
        applyCardContribution(g, cardId, target, { enhanced: true }, "enhanced");
        reconcileCardEffects(g, target, catalog, rng);
        if (/enhance the first/i.test(auto.enhancedImmediate)) break;
      }
    }
    if (/randomly select another face-up, unenhanced/i.test(auto.enhancedImmediate)) {
      enhanceRandomOther(g, [cardId], catalog, rng);
    }
  }
  return helpers.includes("lock") || helpers.includes("promptFaceUp") || helpers.includes("discardCard");
}

/**
 * Run an immediate card. Returns true when this flip should not also queue a line.
 * Watched later flips are handled by noteInstantFlip.
 */
export function beginInstant(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng): boolean {
  const card = g.cards[cardId];
  const auto = card ? autoOf(catalog, card.index) : undefined;
  if (!card || !auto?.isImmediate) return false;
  const base = auto.baseImmediate || "";
  const enhanced = auto.enhancedImmediate || "";
  const helpers = auto.helpers;
  if (helpers.includes("capMargin") && card.enhanced && /immediately end/i.test(enhanced)) {
    checkAutoEnd(g, true);
    return true;
  }
  if (helpers.includes("discardCard") && !helpers.includes("promptOnFlip") && !helpers.includes("lock")) {
    applyRockyStart(g, cardId, rng);
    return true;
  }
  if (helpers.includes("selectRandom") && helpers.includes("revalueCard") && !helpers.includes("promptFaceUp")) {
    applyTunnelVision(g, cardId, rng, true);
    return true;
  }
  if (helpers.includes("promptFaceUp")) {
    startBoard(g, cardId, base, helpers);
    return true;
  }
  if (helpers.includes("lock") || helpers.includes("promptOnFlip") || helpers.includes("forceAvailableCard")) {
    return startWatch(g, cardId, catalog, rng, base, enhanced);
  }
  return false;
}

/** A later flip while an instant card is still resolving. True means the new card's own effect waits. */
export function noteInstantFlip(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng): boolean {
  return noteWatch(g, cardId, catalog, rng);
}

export function answerInstant(g: GameState, answer: string, catalog: CatalogCard[], rng: Rng): boolean {
  const purpose = g.play?.prompt?.purpose;
  if (purpose === "watch") return answerWatch(g, answer, catalog, rng);
  if (purpose === "board") return answerBoard(g, answer, catalog, rng);
  return false;
}
