import type {
  CardAutomation,
  CatalogCard,
  GameState,
  PlayState,
  ProjectSnap,
  QueuedEffect,
  QueuedStyle,
} from "./types";
import {
  confirmEnd,
  discardCard,
  draw,
  move,
  redeal,
  setCardValue,
  type Rng,
} from "./game";

const PROJECT_HELPERS = new Set(["queueProjectMod", "queueStake", "queueRush"]);
const UNITS = ["Days", "Weeks", "Fortnights", "Months", "Seasons", "Years", "Decades"];

export function emptyPlay(): PlayState {
  return {
    queue: [],
    locks: { endGame: false, flip: false },
    deferRemaining: null,
    marginCap: null,
    flipWatch: null,
    doomCopies: {},
    prompt: null,
    storytellerPrompts: [],
    spotlight: [],
    suspendCategories: false,
  };
}

function play(g: GameState): PlayState {
  if (!g.play) g.play = emptyPlay();
  return g.play;
}

function defFor(catalog: CatalogCard[], index: number): CatalogCard | undefined {
  return catalog.find((card) => card.index === index);
}

function automation(catalog: CatalogCard[], index: number): CardAutomation | undefined {
  return defFor(catalog, index)?.automation;
}

function parsedInstruction(helper: string, text: string): Record<string, unknown> {
  const lower = text.toLowerCase();
  const amountMatch = lower.match(/(\d+)/);
  const amount = lower.includes("all") ? "all" : Number(amountMatch?.[1] || 1);
  if (helper === "queueTracker") {
    const tracker = lower.includes("willpower")
      ? "willpower"
      : lower.includes("health")
        ? "health"
        : lower.includes("hunger")
          ? "hunger"
          : lower.includes("stain") || lower.includes("humanity")
            ? "humanity"
            : "";
    return {
      tracker,
      amount,
      damageType: lower.includes("aggravated") ? "aggravated" : "superficial",
    };
  }
  if (helper === "queueXP") return { amount: lower.includes("cost") ? -Math.abs(Number(amount) || 0) : amount };
  if (helper === "queueProjectMod") {
    if (lower.includes("halve")) return { op: "halve" };
    if (lower.includes("one step") || lower.includes("increment")) return { op: "stepUnit" };
    return { op: "add", amount };
  }
  return {};
}

function primaryHelper(auto: CardAutomation | undefined): string {
  if (!auto) return "queueNote";
  return (
    auto.helpers.find((name) => name.startsWith("queue")) ||
    auto.helpers[0] ||
    "queueNote"
  );
}

function listLine(name: string, text: string, enhanced: boolean): string {
  const label = enhanced ? `${name} (Enhanced)` : name;
  const body = text.replace(/^"|"$/g, "").split("|")[0]?.trim() || text.trim();
  return body ? `${label}: ${body}` : label;
}

function broadcastOf(auto: CardAutomation | undefined, enhanced: boolean): string {
  if (!auto) return "";
  return enhanced ? auto.enhancedBroadcast : auto.baseBroadcast;
}

function queuedOf(auto: CardAutomation | undefined, enhanced: boolean): string {
  if (!auto) return "";
  return enhanced ? auto.enhancedQueued : auto.baseQueued;
}

export function registerQueued(g: GameState, cardId: string, catalog: CatalogCard[]) {
  const card = g.cards[cardId];
  if (!card) return;
  const auto = automation(catalog, card.index);
  const text = queuedOf(auto, card.enhanced);
  if (!text.trim() && !auto?.helpers.some((name) => name.startsWith("queue"))) return;
  const styles: QueuedStyle[] = [card.enhanced ? "enhanced" : "base"];
  if (card.category === "Benefit") styles.push("benefit");
  const entry: QueuedEffect = {
    id: card.publicId,
    isProjectEffect: Boolean(auto?.helpers.some((name) => PROJECT_HELPERS.has(name))),
    styles,
    listDisplay: listLine(card.name, text, card.enhanced),
    broadcastMsg: broadcastOf(auto, card.enhanced),
    helper: primaryHelper(auto),
    effectData: {
      helper: primaryHelper(auto),
      mechanics: card.enhanced ? auto?.enhancedMechanics || "" : auto?.baseMechanics || "",
      instruction: text,
      ...parsedInstruction(primaryHelper(auto), text),
    },
  };
  const state = play(g);
  const at = state.queue.findIndex((item) => item.id === card.publicId && !item.styles.includes("duplicateEffect"));
  if (at >= 0) state.queue[at] = entry;
  else state.queue.push(entry);
}

export function syncQueued(g: GameState, cardId: string, catalog: CatalogCard[]) {
  const card = g.cards[cardId];
  if (!card) return;
  const state = play(g);
  if (card.negated) {
    for (const item of state.queue) {
      if (item.id !== card.publicId) continue;
      item.broadcastMsg = "";
      item.effectData = undefined;
      if (!item.styles.includes("negated")) item.styles.push("negated");
    }
    return;
  }
  registerQueued(g, cardId, catalog);
}

export function dropQueued(g: GameState, publicId: string) {
  const state = play(g);
  state.queue = state.queue.filter((item) => item.id !== publicId);
}

function slotOf(g: GameState, id: string): number | null {
  for (let i = 1; i <= 14; i++) {
    if (g.slots[i] === id) return i;
  }
  return null;
}

function faceUpCategories(g: GameState): Set<string> {
  const cats = new Set<string>();
  for (const card of Object.values(g.cards)) {
    if (card.zone === "slot" && card.up && card.category) cats.add(card.category);
  }
  return cats;
}

function nextDoomId(g: GameState, index: number): string {
  let n = 1;
  while (g.cards[`${index}-doom-${n}`]) n += 1;
  return `${index}-doom-${n}`;
}

/** Add copies of every Rare in this roll's deck. Category matches go to the discard. */
export function addRareCopies(
  g: GameState,
  catalog: CatalogCard[],
  copies: number,
  rollType: string,
) {
  const showing = faceUpCategories(g);
  for (const def of catalog) {
    if (def.rarity !== "Rare") continue;
    if (!def.rollTypes[rollType as keyof typeof def.rollTypes]) continue;
    for (let i = 0; i < copies; i++) {
      const id = nextDoomId(g, def.index);
      const matching = def.category !== "" && showing.has(def.category);
      g.cards[id] = {
        id,
        publicId: id,
        index: def.index,
        name: def.name,
        category: def.category,
        rarity: def.rarity,
        value: def.value === "X" ? 0 : def.value,
        printedValue: def.value,
        rollTypes: def.rollTypes,
        imageStem: def.imageStem,
        zone: matching ? "discard" : "deck",
        up: false,
        enhanced: false,
        negated: false,
        revalued: false,
      };
    }
  }
}

/**
 * Impending Doom. Base adds two of each Rare and redeals face-down cards once.
 * A later enhancement adds two more. Already enhanced on the first apply adds four, then redeals once.
 */
export function applyImpendingDoom(
  g: GameState,
  cardId: string,
  catalog: CatalogCard[],
  rng: Rng,
) {
  const card = g.cards[cardId];
  if (!card || card.negated) return;
  const state = play(g);
  const already = state.doomCopies[cardId] || 0;
  const target = card.enhanced ? 4 : 2;
  const add = target - already;
  if (add <= 0) return;
  addRareCopies(g, catalog, add, g.target.rollType);
  state.doomCopies[cardId] = already + add;
  redeal(g, rng);
}

function runHelpers(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  const card = g.cards[cardId];
  if (!card) return;
  const auto = automation(catalog, card.index);
  if (!auto) return;
  const state = play(g);
  if (auto.helpers.includes("capMargin")) state.marginCap = 0;
  if (auto.helpers.includes("setCategoryRule")) state.suspendCategories = true;
  if (auto.helpers.includes("onEachFlip")) {
    state.flipWatch = { cardId, amount: 1, cap: card.enhanced ? 0 : null };
  }
  if (auto.helpers.includes("invalidateCard")) {
    discardCard(g, cardId, rng);
    return;
  }
  if (auto.helpers.includes("cloneRares")) applyImpendingDoom(g, cardId, catalog, rng);
  if (auto.helpers.includes("endGame") && auto.helpers.includes("forceAvailableCard") === false) {
    const text = `${auto.baseImmediate} ${auto.enhancedImmediate}`.toLowerCase();
    if (text.includes("ten") && faceUpCount(g) >= 10) confirmEnd(g);
  }
  if (auto.helpers.includes("promptStoryteller")) {
    state.storytellerPrompts.push({
      cardId: card.publicId,
      text: card.enhanced ? auto.enhancedImmediate || auto.enhancedQueued : auto.baseQueued,
      source: "storyteller",
    });
  }
  if (auto.helpers.includes("promptPlayer") && !state.prompt) {
    state.prompt = {
      cardId: card.publicId,
      text: card.enhanced ? auto.enhancedQueued || auto.baseQueued : auto.baseQueued,
      options: [],
      selectCount: 1,
      input: "text",
    };
    state.locks.flip = true;
  }
}

function faceUpCount(g: GameState): number {
  let n = 0;
  for (const card of Object.values(g.cards)) {
    if (card.zone === "slot" && card.up) n += 1;
  }
  return n;
}

export function afterReveal(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  const state = play(g);
  const card = g.cards[cardId];
  if (!card) return;
  if (state.deferRemaining != null) {
    if (state.deferRemaining > 0) state.deferRemaining -= 1;
    return;
  }
  if (state.flipWatch && state.flipWatch.cardId !== cardId) {
    const watch = g.cards[state.flipWatch.cardId];
    if (watch && !watch.negated && state.flipWatch.cap !== 0) {
      watch.value += state.flipWatch.amount;
      watch.revalued = true;
    }
  }
  runHelpers(g, cardId, catalog, rng);
  if (g.cards[cardId]?.zone === "slot") registerQueued(g, cardId, catalog);
}

export function afterEnhance(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  const auto = automation(catalog, g.cards[cardId]?.index ?? -1);
  if (auto?.helpers.includes("cloneRares")) applyImpendingDoom(g, cardId, catalog, rng);
  syncQueued(g, cardId, catalog);
}

export function afterNegate(g: GameState, cardId: string, catalog: CatalogCard[]) {
  syncQueued(g, cardId, catalog);
}

export function afterDiscard(g: GameState, cardId: string) {
  const card = g.cards[cardId];
  if (card) dropQueued(g, card.publicId);
}

/** Write the player's answer into that card's queue line and broadcast. */
export function answerPlayerPrompt(g: GameState, text: string): boolean {
  const state = play(g);
  const prompt = state.prompt;
  if (!prompt) return false;
  const answer = text.trim();
  if (!answer) return false;
  for (const item of state.queue) {
    if (item.id !== prompt.cardId) continue;
    item.listDisplay = `${item.listDisplay} — ${answer}`;
    if (item.broadcastMsg) item.broadcastMsg = `${item.broadcastMsg} ${answer}`;
    item.effectData = { ...(item.effectData || {}), choice: answer };
  }
  state.prompt = null;
  state.locks.flip = false;
  return true;
}

function stepUnit(unit: string): string {
  const at = UNITS.indexOf(unit);
  if (at <= 0) return "Days";
  return UNITS[at - 1] ?? "Days";
}

/** Apply queued project changes inside the companion. Rush is recorded and does not move the project. */
export function applyProjectEffects(projects: ProjectSnap[], queue: QueuedEffect[]): ProjectSnap[] {
  const next = projects.map((project) => ({ ...project }));
  for (const item of queue) {
    if (!item.isProjectEffect || item.styles.includes("negated")) continue;
    const data = item.effectData || {};
    const id = String(data.projectId || "");
    const project = next.find((row) => row.id === id) || next[0];
    if (!project) continue;
    if (item.helper === "queueRush") {
      data.rushRecorded = true;
      continue;
    }
    if (item.helper !== "queueProjectMod" && item.helper !== "queueStake") continue;
    const op = String(data.op || "add");
    const amount = Number(data.amount || 0);
    if (op === "halve") project.die = Math.ceil(project.die / 2);
    else if (op === "stepUnit") project.incrementUnit = stepUnit(project.incrementUnit);
    else if (op === "multiply") project.die = project.die * (amount || 1);
    else if (op === "set") project.die = amount;
    else project.dieMod += amount;
    if (item.helper === "queueStake") {
      data.staked = true;
    }
    const shown = project.die + project.dieMod;
    item.listDisplay = `${item.listDisplay} (die ${shown}, ${project.incrementUnit})`;
  }
  return next;
}

export function dealTemp(g: GameState, slot: number, rng: Rng): string | null {
  return draw(g, slot, rng);
}

export function spotlight(g: GameState, ids: string[]) {
  play(g).spotlight = ids;
}

export function revalue(g: GameState, cardId: string, value: number) {
  setCardValue(g, cardId, value);
}

export function sendToDiscard(g: GameState, cardId: string) {
  move(g, cardId, "discard");
  const slot = slotOf(g, cardId);
  if (slot != null) g.slots[slot] = undefined;
}
