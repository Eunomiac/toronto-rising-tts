import type { BoardStep, CatalogCard, GameState, WatchStep } from "./types";
import { confirmEnd, discardCard, draw, move, redeal, restrictCategory, type Rng } from "./game";
import { resumeDeferred, syncQueued } from "./effects";

const ORDINALS: Record<string, number> = { eighth: 8, ninth: 9, tenth: 10 };

function play(g: GameState) {
  return g.play;
}

function autoOf(catalog: CatalogCard[], index: number) {
  return catalog.find((card) => card.index === index)?.automation;
}

function slotOf(g: GameState, id: string): number | null {
  for (let i = 1; i <= 14; i++) if (g.slots[i] === id) return i;
  return null;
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

function endIfTen(g: GameState) {
  if (faceUpIds(g).length >= 10) confirmEnd(g);
}

function dealInto(g: GameState, slots: number[], rng: Rng) {
  const empty = slots.filter((slot) => !g.slots[slot]);
  if (empty.length < slots.length && empty.length === 0 && slots.length > 0) {
    const extras = [11, 12, 13, 14].filter((slot) => !g.slots[slot]);
    if (extras.length < slots.length) {
      confirmEnd(g);
      return;
    }
    for (const slot of extras.slice(0, slots.length)) draw(g, slot, rng);
    return;
  }
  for (const slot of slots) if (!g.slots[slot]) draw(g, slot, rng);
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
): { step: Omit<WatchStep, "kind" | "sourceId" | "seen">; deals: { faces: number; slots: number[] }[] } | null {
  const lines = bullets(base);
  if (!lines.some((line) => /LOCK UNTIL RESOLVED|flips their next card|has flipped|next two cards/i.test(line))) {
    return null;
  }
  const deals: { faces: number; slots: number[] }[] = [];
  let need = 0;
  let mode: WatchStep["mode"] = "enhance";
  let discardCount = 1;
  for (const line of lines) {
    const ordinal = line.match(/If this is the (eighth|ninth|tenth) Complication flipped, deal/i);
    if (ordinal?.[1]) {
      const faces = ORDINALS[ordinal[1].toLowerCase()];
      const slots = [...line.matchAll(/Slot #(\d+)/gi)]
        .map((match) => Number(match[1]))
        .filter((slot) => Number.isFinite(slot));
      if (faces) deals.push({ faces, slots });
    }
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
    deals,
    step: {
      defer: /DEFER UNTIL RESOLVED/i.test(base),
      need,
      mode,
      discardCount,
      enhanceKept: /chose to keep the card, Enhance|Enhance the card they keep|Enhance the first/i.test(extra),
      revalueKept: /value of the kept card to 0/i.test(enhanced) && isEnhanced ? 0 : null,
      endIfTen: /ten or more/i.test(base),
      alsoRandomEnhance: /Randomly select another face-up, unenhanced/i.test(isEnhanced ? enhanced : ""),
    },
  };
}

function finishWatch(g: GameState, step: WatchStep, catalog: CatalogCard[], rng: Rng) {
  const state = play(g);
  state.locks.endGame = false;
  state.locks.flip = false;
  state.sequence = null;
  state.spotlight = [];
  if (step.endIfTen) endIfTen(g);
  if (g.ended) return;
  if (!step.defer) return;
  for (const id of step.seen) {
    if (g.cards[id]?.zone === "slot") resumeDeferred(g, id, catalog, rng);
  }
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
  state.prompt = {
    cardId: publicId(g, step.sourceId),
    text: discard ? "Choose which cards to discard." : "Choose a card.",
    options: step.seen.map((id) => ({ id: publicId(g, id), label: g.cards[id]?.name || id })),
    selectCount: discard ? step.discardCount : 1,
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
  if (step.mode === "zero") {
    card.value = 0;
    card.revalued = true;
  }
  if (step.mode === "enhance") card.enhanced = true;
  step.seen.push(cardId);
  if (step.seen.length < step.need) return step.defer;
  if (step.mode === "discard" || step.mode === "discardOrKeep") {
    openWatchPrompt(g, step);
    return true;
  }
  const first = step.seen[0];
  const firstCard = first ? g.cards[first] : undefined;
  if (step.mode === "zero" && step.enhanceKept && firstCard) firstCard.enhanced = true;
  if (step.alsoRandomEnhance) enhanceRandomOther(g, step.seen, catalog, rng);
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
  chosen.enhanced = true;
  syncQueued(g, id, catalog);
}

export function answerWatch(g: GameState, answer: string, catalog: CatalogCard[], rng: Rng): boolean {
  const state = play(g);
  const step = state.sequence;
  if (!step || step.kind !== "watch") return false;
  const chosen = answer.split("\n").map((part) => part.trim()).filter(Boolean);
  state.prompt = null;
  if (step.mode === "discardOrKeep") {
    const id = step.seen[0];
    if (chosen[0] === "discard" && id) discardCard(g, id, rng);
    else if (id && g.cards[id]) {
      if (step.enhanceKept) g.cards[id].enhanced = true;
      if (step.revalueKept != null) {
        g.cards[id].value = step.revalueKept;
        g.cards[id].revalued = true;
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
      if (step.enhanceKept) g.cards[id].enhanced = true;
      if (step.revalueKept != null) {
        g.cards[id].value = step.revalueKept;
        g.cards[id].revalued = true;
      }
    }
  }
  finishWatch(g, step, catalog, rng);
  return true;
}

function startWatch(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng, base: string, enhanced: string): boolean {
  const card = g.cards[cardId];
  const planned = planWatch(base, enhanced, Boolean(card?.enhanced));
  if (!planned || !card) return false;
  const slot = slotOf(g, cardId);
  if (/Slot #11 or Slot #12/i.test(base) && slot != null && slot >= 11) {
    confirmEnd(g);
    return true;
  }
  const state = play(g);
  state.locks.endGame = true;
  const faces = faceUpIds(g).length;
  for (const deal of planned.deals) {
    if (deal.faces === faces) dealInto(g, deal.slots, rng);
  }
  if (g.ended) return true;
  state.sequence = { kind: "watch", sourceId: cardId, seen: [], ...planned.step };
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
  const slot = slotOf(g, cardId);
  if (/Slot #11 or Slot #12/i.test(base) && slot != null && slot >= 11) {
    confirmEnd(g);
    return true;
  }
  const state = play(g);
  state.locks.endGame = /End Game/i.test(base);
  state.locks.flip = /Player Can Flip Cards/i.test(base);
  const step: BoardStep = {
    kind: "board",
    sourceId: cardId,
    phase: helpers.includes("resolveAgain") ? "again" : "negate",
    endIfTen: /ten or more/i.test(base),
    enhanceChosen: helpers.includes("enhanceCard"),
    extraRandom: helpers.includes("selectRandom"),
    chosenId: null,
  };
  state.sequence = step;
  if (step.phase === "again") {
    const ids = faceUpIds(g).filter((id) => id !== cardId);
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
      resumeDeferred(g, id, catalog, rng);
      const again = g.play.queue.find((item) => item.id === publicId(g, id));
      if (again) g.play.queue.push({ ...again, styles: [...again.styles, "duplicateEffect"] });
      if (step.enhanceChosen && g.cards[id]) g.cards[id].enhanced = true;
    }
    releaseBoard(g, step);
    return true;
  }
  if (step.phase === "negate") {
    if (id && g.cards[id]) {
      g.cards[id].negated = true;
      for (const item of state.queue) {
        if (item.id === publicId(g, id)) {
          item.broadcastMsg = "";
          item.effectData = undefined;
          if (!item.styles.includes("negated")) item.styles.push("negated");
        }
      }
    }
    if (id === step.sourceId) {
      releaseBoard(g, step);
      return true;
    }
    const source = g.cards[step.sourceId];
    const floor = source?.value ?? 0;
    const zeros = faceUpIds(g).filter((cardId) => (g.cards[cardId]?.value ?? 0) >= floor);
    if (helpersOf(g, step.sourceId, catalog).includes("revalueCard") && zeros.length) {
      step.phase = "zero";
      openBoardPrompt(g, step, zeros, "Choose a card. Its value becomes zero.");
      return true;
    }
    if (step.extraRandom) enhanceRandomOther(g, [step.sourceId], catalog, rng);
    releaseBoard(g, step);
    return true;
  }
  if (id && g.cards[id]) {
    g.cards[id].value = 0;
    g.cards[id].revalued = true;
    step.chosenId = id;
    if (step.enhanceChosen) g.cards[id].enhanced = true;
  }
  releaseBoard(g, step);
  return true;
}

function helpersOf(g: GameState, id: string, catalog: CatalogCard[]): string[] {
  return autoOf(catalog, g.cards[id]?.index ?? -1)?.helpers || [];
}

function releaseBoard(g: GameState, step: BoardStep) {
  const state = play(g);
  state.locks.endGame = false;
  state.locks.flip = false;
  state.sequence = null;
  state.spotlight = [];
  state.prompt = null;
  if (step.endIfTen) endIfTen(g);
}

function applyRepeatMistakes(g: GameState, cardId: string, rng: Rng, enhanced: boolean) {
  play(g).suspendCategories = true;
  for (const card of Object.values(g.cards)) {
    if (card.zone === "discard" && card.category) {
      card.zone = "deck";
      card.up = false;
    }
  }
  for (let i = 1; i <= 14; i++) {
    const id = g.slots[i];
    if (id && id !== cardId && g.cards[id] && !g.cards[id].up) move(g, id, "deck");
  }
  redeal(g, rng);
  if (!enhanced) return;
  const seen = new Set<string>();
  for (let i = 1; i <= 14; i++) {
    const id = g.slots[i];
    const card = id ? g.cards[id] : undefined;
    if (!card?.category) continue;
    if (seen.has(card.category)) {
      card.value = 0;
      card.revalued = true;
    } else seen.add(card.category);
  }
}

export function releaseCategoryRule(g: GameState, index: number, catalog: CatalogCard[], rng: Rng) {
  const helpers = autoOf(catalog, index)?.helpers || [];
  if (!helpers.includes("setCategoryRule")) return;
  const state = play(g);
  state.suspendCategories = false;
  const categories: Record<string, boolean> = {};
  for (const id of faceUpIds(g)) {
    const category = g.cards[id]?.category;
    if (category) categories[category] = true;
  }
  restrictCategory(g, categories, rng);
}

function applyRockyStart(g: GameState, cardId: string, rng: Rng) {
  const card = g.cards[cardId];
  if (!card) return;
  if (faceUpIds(g).length > 1) {
    discardCard(g, cardId, rng);
    return;
  }
  if (card.enhanced) {
    card.value = -4;
    card.revalued = true;
  }
}

function applyTunnelVision(g: GameState, cardId: string, rng: Rng) {
  const ups = faceUpIds(g);
  if (!ups.length) return;
  const first = ups[Math.floor(rng() * ups.length)];
  const firstCard = first ? g.cards[first] : undefined;
  if (firstCard && firstCard.value !== 0) {
    firstCard.value = 0;
    firstCard.revalued = true;
  }
  const source = g.cards[cardId];
  if (!source?.enhanced) return;
  const highest = Math.max(...ups.map((id) => g.cards[id]?.value ?? 0));
  const pool = ups.filter((id) => (g.cards[id]?.value ?? 0) === highest);
  const second = pool[Math.floor(rng() * pool.length)];
  const secondCard = second ? g.cards[second] : undefined;
  if (secondCard) {
    secondCard.value = 0;
    secondCard.revalued = true;
  }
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
  if (helpers.includes("capMargin")) {
    play(g).marginCap = 0;
    if (card.enhanced && /immediately end/i.test(enhanced)) confirmEnd(g);
  }
  if (helpers.includes("onEachFlip")) {
    play(g).flipWatch = { cardId, amount: 1, cap: card.enhanced ? 0 : null };
  }
  if (helpers.includes("setCategoryRule")) applyRepeatMistakes(g, cardId, rng, card.enhanced);
  if (helpers.includes("discardCard") && !helpers.includes("promptOnFlip") && !helpers.includes("lock")) {
    applyRockyStart(g, cardId, rng);
    return true;
  }
  if (helpers.includes("selectRandom") && helpers.includes("revalueCard") && !helpers.includes("promptFaceUp")) {
    applyTunnelVision(g, cardId, rng);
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
