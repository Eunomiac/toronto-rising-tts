// Copied from the deck app. That project does not use noUncheckedIndexedAccess.
// @ts-nocheck
import {
  afterDiscard,
  afterEnhance,
  afterNegate,
  afterReveal,
  emptyPlay,
  refreshCategoryValues,
} from "./effects";
import { buildDeckInstances, newPublicId } from "./rarity";
import { immediateRule } from "./cardRules";
import { recordCardMotion, recordDeal } from "./motionSteps";
import type {
  CatalogCard,
  CardInstance,
  GameState,
  ProjectSnap,
  PublicTotals,
  TargetRoll,
} from "./types";

export type Rng = () => number;

function now() {
  return Date.now();
}

function touch(g: GameState) {
  g.updatedAt = now();
}

function catalogPause(catalog: CatalogCard[], index: number): boolean {
  const def = catalog.find((c) => c.index === index);
  return def == null || def.requiresPause !== false;
}

export function createGame(
  target: TargetRoll,
  catalog: CatalogCard[],
  rng: Rng = Math.random,
  id = cryptoRandomId(),
): GameState {
  const instances = buildDeckInstances(catalog, target.rollType);
  if (instances.length < 10) {
    throw new Error(
      `Not enough eligible cards for roll type ${target.rollType} (${instances.length})`,
    );
  }
  const cards: Record<string, CardInstance> = {};
  for (const partial of instances) {
    cards[partial.id] = {
      ...partial,
      zone: "deck",
      up: false,
      enhanced: false,
      negated: false,
      revalued: false,
    };
  }
  const g: GameState = {
    version: 1,
    id,
    target,
    cards,
    slots: {},
    adjust: 0,
    autoDiscard: true,
    mode: "stop",
    selectedIds: [],
    highlightId: null,
    last: null,
    exhausted: false,
    enhanceNext: false,
    ended: false,
    finalTotal: null,
    play: emptyPlay(),
    projects: [] as ProjectSnap[],
    catalog,
    createdAt: now(),
    updatedAt: now(),
  };
  shuffleDeckIds(g, rng);
  for (let slot = 1; slot <= 10; slot++) draw(g, slot, rng);
  return g;
}

function cryptoRandomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 14);
}

function deckIds(g: GameState): string[] {
  return Object.keys(g.cards)
    .filter((id) => g.cards[id].zone === "deck")
    .sort();
}

function shuffleDeckIds(g: GameState, rng: Rng) {
  const ids = deckIds(g);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  // Order is only used by drawTop; we pick randomly among deck, so shuffle is a no-op
  // for draw() which samples randomly. Kept for future drawTop parity.
  void ids;
}

function pickRandom<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

export function totals(g: GameState): PublicTotals {
  let total = g.adjust;
  let capped = false;
  for (let i = 1; i <= 14; i++) {
    const id = g.slots[i];
    if (!id) continue;
    const c = g.cards[id];
    if (c && c.zone === "slot" && c.up && !isDeferred(g, id)) {
      total += currentCardValue(g, c);
      if ((c.index === 9 || g.play?.marginCap === 0) && !c.negated) capped = true;
    }
  }
  const margin = g.target.margin + total;
  const cap = g.play?.marginCap;
  return {
    complicationsTotal: total,
    adjustedMargin: capped ? Math.min(cap ?? 0, margin) : margin,
    buzzkillCapped: capped,
    originalMargin: g.target.margin,
  };
}

export function draw(g: GameState, slot: number, rng: Rng = Math.random): string | null {
  if (g.ended || g.slots[slot] || !Number.isInteger(slot) || slot < 1) return null;
  if (slot > 14) {
    checkAutoEnd(g, true);
    return null;
  }
  const pool = deckIds(g);
  if (pool.length === 0) {
    g.exhausted = true;
    g.slots[slot] = undefined;
    touch(g);
    return null;
  }
  g.exhausted = pool.length === 1;
  const id = pickRandom(pool, rng);
  const c = g.cards[id];
  c.zone = "slot";
  c.up = false;
  c.enhanced = false;
  c.negated = false;
  c.categoryRemoved = false;
  c.revalued = false;
  c.value = c.printedValue === "X" ? 0 : c.printedValue;
  g.slots[slot] = id;
  if (slot > 10) g.play.lastDealtSpillSlot = Math.max(slot, g.play.lastDealtSpillSlot ?? 10);
  recordDeal(g, slot);
  touch(g);
  return id;
}

function clearSlotOf(g: GameState, id: string): number | null {
  for (let i = 1; i <= 14; i++) {
    if (g.slots[i] === id) {
      if (i > 10) g.play.lastDealtSpillSlot = Math.max(i, g.play.lastDealtSpillSlot ?? 10);
      g.slots[i] = undefined;
      return i;
    }
  }
  return null;
}

export function move(g: GameState, id: string, zone: "deck" | "discard") {
  const c = g.cards[id];
  if (!c) throw new Error(`Unknown card ${id}`);
  clearSlotOf(g, id);
  c.zone = zone;
  c.up = false;
  touch(g);
}

export function redeal(g: GameState, rng: Rng = Math.random) {
  refreshBoard(g, true, requiredFlipCount(g), rng);
}

export function restrictCategory(
  g: GameState,
  category: string | Record<string, boolean>,
  rng: Rng = Math.random,
) {
  if (!g.autoDiscard) return;
  const match = (cat: string) => {
    if (!cat) return false;
    if (typeof category === "string") return cat === category && category !== "";
    return category[cat] === true;
  };
  const removed: string[] = [];
  for (const [id, c] of Object.entries(g.cards)) {
    if (
      match(c.category) &&
      (c.zone === "deck" || (c.zone === "slot" && !c.up))
    ) {
      removed.push(id);
    }
  }
  removed.sort();
  const slots: number[] = [];
  for (const id of removed) {
    const slot = clearSlotOf(g, id);
    if (slot != null) slots.push(slot);
    const c = g.cards[id];
    c.zone = "discard";
    c.up = false;
    c.categoryRemoved = true;
  }
  slots.sort((a, b) => a - b);
  for (const i of slots) draw(g, i, rng);
  touch(g);
}

/** Fill missing opaque ids on cards loaded from older persisted rooms. */
export function ensureCardPublicIds(g: GameState): boolean {
  let changed = false;
  for (const c of Object.values(g.cards)) {
    if (!c.publicId) {
      c.publicId = newPublicId();
      changed = true;
    }
  }
  return changed;
}

/** Map a client card id (opaque publicId or legacy internal id) to the internal id. */
export function resolveClientCardId(g: GameState, clientId: string): string | null {
  if (!clientId) return null;
  if (g.cards[clientId]) return clientId;
  for (const c of Object.values(g.cards)) {
    if (c.publicId === clientId) return c.id;
  }
  return null;
}

function toPublicCardId(g: GameState, internalId: string | null): string | null {
  if (!internalId) return null;
  return g.cards[internalId]?.publicId ?? internalId;
}

export function reveal(
  g: GameState,
  clientId: string,
  catalog: CatalogCard[],
  rng: Rng = Math.random,
): { ok: boolean; pause: boolean } {
  if (g.ended || g.mode !== "stop") return { ok: false, pause: false };
  const id = resolveClientCardId(g, clientId);
  if (!id) return { ok: false, pause: false };
  const c = g.cards[id];
  if (!c || c.zone !== "slot" || c.up) return { ok: false, pause: false };
  const pause = catalogPause(catalog, c.index);
  g.play.firstFlipId ??= g.last ?? id;
  c.up = true;
  c.hasFlipped = true;
  g.last = id;
  if (g.enhanceNext) {
    c.enhanced = true;
    g.enhanceNext = false;
  }
  // requiresPause no longer parks for Storyteller — player keeps flipping in "stop".
  g.selectedIds = [];
  g.mode = "stop";
  g.highlightId = null;
  recordCardMotion(g, "reveal", id);
  afterReveal(g, id, catalog, rng);
  touch(g);
  return { ok: true, pause };
}

function removeFromSelection(g: GameState, id: string) {
  g.selectedIds = g.selectedIds.filter((x) => x !== id);
  if (g.highlightId === id) g.highlightId = null;
}

export function discardCard(
  g: GameState,
  cardId: string,
  rng: Rng = Math.random,
  sourceId?: string,
): boolean {
  const c = g.cards[cardId];
  if (g.ended || !c || c.zone !== "slot" || !c.up) return false;
  recordCardMotion(g, "discard", cardId, sourceId);
  clearSlotOf(g, cardId);
  c.zone = "discard";
  c.up = false;
  c.categoryRemoved = false;
  removeFromSelection(g, cardId);
  g.mode = "stop";
  afterDiscard(g, cardId, rng);
  touch(g);
  return true;
}

/** Fill any empty primary slots (1–10) from the deck. */
export function fillEmptyPrimarySlots(g: GameState, rng: Rng = Math.random) {
  refreshBoard(g, false, requiredFlipCount(g), rng);
}

export function isDeferred(g: GameState, cardId: string) {
  const step = g.play?.sequence;
  return Boolean(g.play?.deferredCards?.includes(cardId) ||
    (step?.kind === "watch" && step.defer && step.seen.includes(cardId)));
}

export function requiredFlipCount(g: GameState) {
  const step = g.play?.sequence;
  return step?.kind === "watch" ? Math.max(0, step.need - step.seen.length) : 0;
}

export function faceDownCount(g: GameState) {
  return Object.values(g.slots).filter((id) => id && !g.cards[id]?.up).length;
}

export function currentCardValue(g: GameState, card: CardInstance) {
  const value = Number.isFinite(card.value) ? card.value : 0;
  if (g.play?.zeroedCategories?.includes(card.id)) return 0;
  if (card.enhanced && !card.negated && !isDeferred(g, card.id) && immediateRule(card)?.kind === "flipValue") {
    return Math.min(value, 0);
  }
  return value;
}

export function refreshBoard(
  g: GameState,
  isRefreshingFacedown = false,
  minFaceDown = requiredFlipCount(g),
  rng: Rng = Math.random,
): boolean {
  if (g.ended) return false;
  if (faceUpCount(g) + minFaceDown > 14) return checkAutoEnd(g, true);
  const occupied = Object.keys(g.slots).filter((slot) => g.slots[Number(slot)]).map(Number);
  const lastDealtSlot = Math.min(14, Math.max(10, g.play.lastDealtSpillSlot ?? 10, ...occupied));
  if (isRefreshingFacedown) {
    for (const id of Object.values(g.slots)) {
      if (id && !g.cards[id]?.up) move(g, id, "deck");
    }
  }
  if (deckIds(g).length <= 20) {
    for (const card of Object.values(g.cards)) {
      if (card.zone === "discard" && !card.category) card.zone = "deck";
    }
  }
  for (let slot = 1; slot <= lastDealtSlot; slot++) {
    if (!g.slots[slot] && !draw(g, slot, rng)) break;
  }
  let remaining = minFaceDown - faceDownCount(g);
  for (let slot = lastDealtSlot + 1; slot <= 14 && remaining > 0; slot++) {
    if (g.slots[slot]) continue;
    if (!draw(g, slot, rng)) break;
    remaining--;
  }
  g.exhausted = deckIds(g).length === 0;
  refreshCategoryValues(g);
  touch(g);
  return !g.ended;
}

export function checkCategories(g: GameState, rng: Rng = Math.random) {
  if (g.ended) return false;
  const blocked = new Set<string>();
  if (g.autoDiscard && !g.play?.suspendCategories) {
    for (const id of Object.values(g.slots)) {
      const card = id && g.cards[id];
      if (card?.up && card.category && !isDeferred(g, id)) blocked.add(card.category);
    }
  }
  let returned = false;
  for (const card of Object.values(g.cards)) {
    if (card.categoryRemoved && !blocked.has(card.category)) {
      card.zone = "deck";
      card.categoryRemoved = false;
      returned = true;
    }
  }
  for (const card of Object.values(g.cards)) {
    if (blocked.has(card.category) && (card.zone === "deck" || (card.zone === "slot" && !card.up))) {
      move(g, card.id, "discard");
      card.categoryRemoved = true;
    }
  }
  return refreshBoard(g, returned, requiredFlipCount(g), rng);
}

/** @deprecated use discardCard */
export function discardSelected(g: GameState, rng: Rng = Math.random): boolean {
  const id = g.selectedIds[0];
  if (!id) return false;
  return discardCard(g, id, rng);
}

export function toggleCategories(g: GameState, rng: Rng = Math.random) {
  g.autoDiscard = !g.autoDiscard;
  if (g.autoDiscard) {
    const categories: Record<string, boolean> = {};
    for (let i = 1; i <= 10; i++) {
      const id = g.slots[i];
      if (!id) continue;
      const c = g.cards[id];
      if (c.up && c.category) categories[c.category] = true;
    }
    restrictCategory(g, categories, rng);
  } else {
    for (const c of Object.values(g.cards)) {
      if (c.zone === "discard" && c.category !== "") {
        c.zone = "deck";
        c.up = false;
      }
    }
    redeal(g, rng);
  }
  touch(g);
}

export function candidates(
  g: GameState,
  mode: "all" | "enhanced" | "normal",
): string[] {
  const out: string[] = [];
  for (let i = 1; i <= 10; i++) {
    const id = g.slots[i];
    if (!id) continue;
    const c = g.cards[id];
    if (
      c.up &&
      !c.negated &&
      (mode === "all" ||
        (mode === "enhanced" && c.enhanced) ||
        (mode === "normal" && !c.enhanced))
    ) {
      out.push(id);
    }
  }
  return out.sort();
}

export function setModeStop(g: GameState) {
  g.mode = "stop";
  g.selectedIds = [];
  g.highlightId = null;
  touch(g);
}

/** Storyteller takes control (player waits). */
export function armSelect(g: GameState) {
  if (g.ended) return;
  g.mode = "select";
  g.highlightId = null;
  touch(g);
}

export function clearSelection(g: GameState) {
  g.selectedIds = [];
  g.highlightId = null;
  touch(g);
}

/** Toggle a face-up card in/out of the Storyteller multi-select set. */
export function toggleSelect(g: GameState, cardId: string): boolean {
  if (g.ended || g.mode === "ended") return false;
  const c = g.cards[cardId];
  if (!c || c.zone !== "slot" || !c.up) return false;
  if (g.selectedIds.includes(cardId)) {
    g.selectedIds = g.selectedIds.filter((x) => x !== cardId);
  } else {
    g.selectedIds = [...g.selectedIds, cardId];
  }
  g.highlightId = null;
  touch(g);
  return true;
}

/** Legacy single-select (sets selectedIds to one id or clears). */
export function selectCard(g: GameState, id: string | null) {
  if (g.ended || g.mode === "ended") return false;
  if (id == null) {
    g.selectedIds = [];
    g.highlightId = null;
    touch(g);
    return true;
  }
  const c = g.cards[id];
  if (!c || c.zone !== "slot" || !c.up) return false;
  g.selectedIds = [id];
  g.highlightId = null;
  touch(g);
  return true;
}

/**
 * Toggle enhance on a face-up card.
 * Off path clears only — does not pass enhancement to another card.
 */
export function toggleEnhance(g: GameState, cardId: string): boolean {
  return enhanceCard(g, cardId, true);
}

export function enhanceCard(g: GameState, cardId: string, isReversing = false, rng: Rng = Math.random): boolean {
  const c = g.cards[cardId];
  if (g.ended || !c || c.zone !== "slot" || !c.up) return false;
  if (c.enhanced && !isReversing) return true;
  c.enhanced = !c.enhanced;
  recordCardMotion(g, "change", cardId);
  afterEnhance(g, cardId, g.catalog || [], rng);
  touch(g);
  return true;
}

export function toggleNegate(
  g: GameState,
  cardId: string,
  rng: Rng = Math.random,
): boolean {
  return negateCard(g, cardId, true, rng);
}

export function negateCard(g: GameState, cardId: string, isReversing = false, rng: Rng = Math.random): boolean {
  const c = g.cards[cardId];
  if (g.ended || !c || c.zone !== "slot" || !c.up) return false;
  if (c.negated && !isReversing) return true;
  c.negated = !c.negated;
  recordCardMotion(g, "change", cardId);
  afterNegate(g, cardId, g.catalog || [], rng);
  touch(g);
  return true;
}

export function adjust(g: GameState, delta: number) {
  g.adjust += delta;
  touch(g);
}

export function setAdjust(g: GameState, value: number) {
  g.adjust = value;
  touch(g);
}

export function setMargin(g: GameState, value: number) {
  g.target.margin = value;
  touch(g);
}

/**
 * Set or clear a revalue. Clicking the same active value again restores the printed base.
 */
export function setCardValue(
  g: GameState,
  cardId: string,
  value: number,
): boolean {
  const c = g.cards[cardId];
  if (!c || c.zone !== "slot" || !c.up) return false;
  if (c.revalued && c.value === value) {
    c.revalued = false;
    c.value =
      typeof c.printedValue === "number" && Number.isFinite(c.printedValue)
        ? c.printedValue
        : 0;
  } else {
    c.value = value;
    c.revalued = true;
  }
  recordCardMotion(g, "change", cardId);
  touch(g);
  return true;
}

export function revalueCard(g: GameState, cardId: string, value: number | null): boolean {
  const card = g.cards[cardId];
  if (g.ended || !card || card.zone !== "slot" || !card.up ||
      (value !== null && !Number.isFinite(value))) return false;
  card.revalued = value !== null || card.printedValue === "X";
  card.value = value ?? (card.printedValue === "X" ? 0 : card.printedValue);
  recordCardMotion(g, "change", cardId);
  touch(g);
  return true;
}

/** Random among multi-selected face-up cards; pulses that winner. */
export function pickRandomSelected(
  g: GameState,
  rng: Rng = Math.random,
): string | null {
  const eligible = g.selectedIds.filter((id) => {
    const c = g.cards[id];
    return c && c.zone === "slot" && c.up;
  });
  if (!eligible.length) return null;
  const winner = pickRandom(eligible, rng);
  g.highlightId = winner;
  g.mode = "select";
  touch(g);
  return winner;
}

/** @deprecated Prefer confirmEnd — player ends without Storyteller confirm. */
export function requestStop(g: GameState) {
  if (g.ended) return false;
  g.mode = "confirm";
  touch(g);
  return true;
}

export function confirmEnd(g: GameState): PublicTotals {
  if (g.ended) return totals(g);
  const t = totals(g);
  g.ended = true;
  g.mode = "ended";
  g.finalTotal = t.complicationsTotal;
  g.selectedIds = [];
  g.highlightId = null;
  if (g.play) {
    const step = g.play.sequence;
    if (step?.kind === "watch" && step.defer) {
      g.play.deferredCards = [...new Set([...(g.play.deferredCards ?? []), ...step.seen])];
    }
    g.play.sequence = null;
    g.play.prompt = null;
    g.play.pendingResolutions = [];
    g.play.suspendedSequences = [];
    g.play.deferActive = false;
    g.play.spotlight = [];
    g.play.locks = { endGame: false, flip: false };
  }
  touch(g);
  return t;
}

export function cancelConfirm(g: GameState) {
  if (g.mode === "confirm") {
    g.mode = "stop";
    touch(g);
  }
}

export function resumePlay(g: GameState) {
  if (g.ended) return;
  g.mode = "stop";
  g.selectedIds = [];
  g.highlightId = null;
  touch(g);
}

export function faceUpCount(g: GameState): number {
  let n = 0;
  for (let i = 1; i <= 14; i++) {
    const id = g.slots[i];
    if (id && g.cards[id].up) n++;
  }
  return n;
}

/** After tenth face-up card, game must end. */
export function checkAutoEnd(g: GameState, isForcing = false): boolean {
  if (g.ended) return false;
  const play = g.play;
  const settling = play?.sequence || play?.prompt || play?.locks.endGame || play?.deferActive ||
    play?.deferredCards?.length || play?.pendingResolutions?.length || play?.suspendedSequences?.length;
  if (isForcing || (!settling && faceUpCount(g) >= 10)) {
    confirmEnd(g);
  }
  return !g.ended;
}

export const maybeAutoEnd = checkAutoEnd;

export function publicCard(g: GameState, slot: number) {
  const card = g.cards[g.slots[slot]];
  if (!card) return null;
  const up = card.up;
  const value = up ? currentCardValue(g, card) : 0;
  return {
    slot, id: card.publicId, up,
    index: up ? card.index : 0,
    name: up ? card.name : "",
    category: up ? card.category : "",
    value,
    printedValue: (up ? card.printedValue : 0) as number | "X",
    enhanced: up && card.enhanced,
    negated: up && card.negated,
    revalued: up && (card.revalued || value !== card.value),
    imageStem: up ? card.imageStem : "",
  };
}

export function publicView(g: GameState) {
  const t = totals(g);
  return {
    id: g.id,
    target: g.target,
    mode: g.mode,
    selectedIds: g.selectedIds
      .map((id) => toPublicCardId(g, id))
      .filter((id): id is string => !!id),
    highlightId: toPublicCardId(g, g.highlightId),
    last: toPublicCardId(g, g.last),
    adjust: g.adjust,
    autoDiscard: g.autoDiscard,
    exhausted: g.exhausted,
    enhanceNext: g.enhanceNext,
    ended: g.ended,
    finalTotal: g.finalTotal,
    totals: t,
    queue: (g.play?.queue ?? []).map(({ effectData: _private, postGame: _postGame, ...entry }) => entry),
    prompt: g.play?.prompt || null,
    locks: g.play?.locks || { endGame: false, flip: false },
    spotlight: g.play?.spotlight || [],
    flipSource: toPublicCardId(g, g.play?.sequence?.sourceId || null),
    requiredFlips: !g.ended ? requiredFlipCount(g) : 0,
    deckCount: deckIds(g).length,
    discardCount: Object.values(g.cards).filter((c) => c.zone === "discard")
      .length,
    tempSlots: Array.from({ length: 4 }, (_, i) => publicCard(g, i + 11)),
    slots: Array.from({ length: 10 }, (_, i) => publicCard(g, i + 1)),
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  };
}

export type PublicGameView = ReturnType<typeof publicView>;
