import type {
  CardAutomation,
  CardEffects,
  CatalogCard,
  GameState,
  PlayState,
  ProjectSnap,
  QueuedEffect,
  QueuedStyle,
  EffectContribution,
} from "./types";
import { answerInstant, applyEffectVersion, beginInstant, noteInstantFlip, requireFlips, startEnhancedWatch } from "./instant";
import { EMPTY_SHEET, statusDecision } from "./sheet";
import { bindAnswers, fill, prepareScript, type ScriptContext } from "./script";
import { immediateRule } from "./cardRules";
import { queueFace } from "./queueRules";
import { prepareQueuedResolution } from "./queuedResolution";
import {
  checkAutoEnd,
  checkCategories,
  draw,
  move,
  isDeferred,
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
    sequence: null,
    marginCap: null,
    flipWatch: null,
    doomCopies: {},
    prompt: null,
    storytellerPrompts: [],
    spotlight: [],
    suspendCategories: false,
  };
}

/** A room saved before effect tracking can keep its existing queue and answers. */
export function restoreDeckEffects(g: GameState) {
  const state = play(g);
  if (g.ended || state.cardEffects) return false;
  const deferred = state.sequence?.kind === "watch" && state.sequence.defer ? state.sequence.seen : [];
  state.deferredCards = [...deferred];
  state.cardEffects = {};
  for (const card of Object.values(g.cards)) {
    if (!card.up || card.zone !== "slot" || deferred.includes(card.id)) continue;
    const effect = cardEffects(g, card.id);
    effect.version = card.negated ? null : card.enhanced ? "enhanced" : "base";
    effect.began = true;
    effect.completed = true;
    const queued = state.queue.find((item) => item.id === card.publicId && item.effectData?.choice);
    if (queued) effect.legacyQueue = structuredClone(queued);
  }
  state.queue = state.queue.filter((item) => !item.styles.includes("negated"));
  return true;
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

const replayScopes = new WeakMap<GameState, string>();

export function currentReplay(g: GameState) {
  return replayScopes.get(g);
}

export function withReplay<T>(g: GameState, replayId: string | undefined, act: () => T): T {
  const previous = currentReplay(g);
  if (replayId) replayScopes.set(g, replayId);
  else replayScopes.delete(g);
  try {
    return act();
  } finally {
    if (previous) replayScopes.set(g, previous);
    else replayScopes.delete(g);
  }
}

export function replayAncestors(g: GameState, sourceId: string): string[] {
  const ancestors = [sourceId];
  for (let id = currentReplay(g); id;) {
    const replay = g.play.replays?.[id];
    if (!replay) break;
    ancestors.push(replay.sourceId);
    id = replay.parentId;
  }
  return ancestors;
}

export function repeatResolution(g: GameState, sourceId: string, targetId: string, catalog: CatalogCard[], rng: Rng) {
  const target = g.cards[targetId];
  if (!target || target.negated || target.zone !== "slot" || isDeferred(g, targetId) ||
      replayAncestors(g, sourceId).includes(targetId)) return;
  const parentId = currentReplay(g);
  const id = `${parentId ?? g.cards[sourceId]?.publicId}:replay:${target.publicId}`;
  (g.play.replays ??= {})[id] = {
    sourceId, targetId, parentId, active: true,
    effect: { version: target.enhanced ? "enhanced" : "base", began: true, completed: true },
  };
  withReplay(g, id, () => {
    if (!beginInstant(g, targetId, catalog, rng)) registerQueued(g, targetId, catalog, rng);
  });
}

export function cardEffects(g: GameState, id: string): CardEffects {
  const state = play(g);
  const replayId = currentReplay(g);
  const replay = replayId && state.replays?.[replayId];
  if (replay && replay.targetId === id) return replay.effect;
  state.cardEffects ??= {};
  return state.cardEffects[id] ??= { version: null };
}

export function refreshCategoryValues(g: GameState) {
  const state = play(g);
  const cards = Object.keys(g.slots).sort((a, b) => Number(a) - Number(b))
    .flatMap((slot) => {
      const id = g.slots[Number(slot)];
      return id && g.cards[id] ? [g.cards[id]] : [];
    });
  const enhancedRule = cards.some((card) => card.up && card.enhanced && !card.negated &&
    !isDeferred(g, card.id) && immediateRule(card)?.kind === "categoryRule");
  const seen = new Set<string>();
  state.zeroedCategories = enhancedRule ? cards.flatMap((card) => {
    if (!card.category || isDeferred(g, card.id)) return [];
    if (seen.has(card.category)) return [card.id];
    seen.add(card.category);
    return [];
  }) : [];
}

type CardChanges = EffectContribution["changes"];

export function applyCardContribution(
  g: GameState,
  sourceId: string,
  cardId: string,
  changes: CardChanges,
  version: EffectContribution["version"] = g.cards[sourceId]?.enhanced ? "enhanced" : "base",
) {
  const card = g.cards[cardId];
  if (!card || g.ended) return;
  const state = play(g);
  const order = (state.effectOrder ?? 0) + 1;
  state.effectOrder = order;
  const effect = cardEffects(g, sourceId);
  const before: CardChanges = {};
  for (const field of Object.keys(changes) as (keyof CardChanges)[]) {
    Object.assign(before, { [field]: card[field] });
  }
  (effect.contributions ??= []).push({ cardId, changes, before, version, order });
  Object.assign(card, changes);
}

function reverseContributions(g: GameState, effect: CardEffects, retainedVersion?: "base") {
  const changes = effect.contributions ?? [];
  const affected = new Set<string>();
  for (const change of [...changes].reverse()) {
    if (change.version === retainedVersion) continue;
    const card = g.cards[change.cardId];
    if (card) {
      for (const field of Object.keys(change.changes) as (keyof CardChanges)[]) {
        const state = play(g);
        const later = [...Object.values(state.cardEffects ?? {}), ...Object.values(state.replays ?? {}).map((replay) => replay.effect)]
          .flatMap((other) => other.contributions ?? [])
          .filter((other) => other.cardId === change.cardId && other.order > change.order && field in other.changes)
          .sort((a, b) => a.order - b.order)[0];
        if (later) {
          if (later.before[field] === change.changes[field]) Object.assign(later.before, { [field]: change.before[field] });
        } else if (card[field] === change.changes[field]) {
          Object.assign(card, { [field]: change.before[field] });
          if (field === "enhanced" || field === "negated") affected.add(card.id);
        }
      }
    }
    changes.splice(changes.indexOf(change), 1);
    (effect.reversed ??= []).unshift(change);
  }
  return affected;
}

function reconcileReplays(
  g: GameState,
  sourceId: string,
  enabled: boolean,
  affected: Set<string>,
  catalog: CatalogCard[],
  rng: Rng,
) {
  const parentId = currentReplay(g);
  for (const [id, replay] of Object.entries(play(g).replays ?? {})) {
    if (replay.sourceId !== sourceId || replay.parentId !== parentId) continue;
    const card = g.cards[replay.targetId];
    const active = enabled && card !== undefined && card.up && card.zone === "slot" &&
      !card.negated && !isDeferred(g, card.id);
    const face = active ? card.enhanced ? "enhanced" : "base" : null;
    const previous = replay.effect.version;
    if (previous === face && replay.active === active) continue;
    const rule = immediateRule(card);
    replay.active = active;
    replay.effect.version = face;
    for (const target of reverseContributions(g, replay.effect, face && previous && rule ? "base" : undefined)) {
      affected.add(target);
    }
    withReplay(g, id, () => {
      if (face) {
        const keep = (change: EffectContribution) => change.version === face ||
          (face === "enhanced" && Boolean(rule) && change.version === "base");
        const changes = replay.effect.reversed?.filter(keep) ?? [];
        replay.effect.reversed = replay.effect.reversed?.filter((change) => !keep(change));
        for (const change of changes) {
          if (g.cards[change.cardId]?.zone !== "slot") continue;
          applyCardContribution(g, replay.targetId, change.cardId, change.changes, change.version);
          if ("enhanced" in change.changes || "negated" in change.changes) affected.add(change.cardId);
        }
        if (!rule) registerQueued(g, replay.targetId, catalog, rng);
      } else {
        dropQueued(g, id);
      }
      reconcileReplays(g, replay.targetId, active, affected, catalog, rng);
    });
  }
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

function scriptContext(g: GameState, vars: Record<string, string> = {}): ScriptContext {
  const sheet = g.sheet || EMPTY_SHEET;
  const decided = statusDecision(sheet.status);
  const resolved = { ...vars };
  if (decided.kind === "highest" && !resolved.STATUSFOCUS) resolved.STATUSFOCUS = decided.focus;
  return {
    pc: g.target.playerLabel || "",
    projects: g.projects || [],
    sheet,
    vars: resolved,
  };
}

function broadcastOf(auto: CardAutomation | undefined, enhanced: boolean): string {
  if (!auto) return "";
  return enhanced ? auto.enhancedBroadcast : auto.baseBroadcast;
}

function queuedOf(auto: CardAutomation | undefined, enhanced: boolean): string {
  if (!auto) return "";
  return enhanced ? auto.enhancedQueued : auto.baseQueued;
}

export function registerQueued(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng = Math.random) {
  const card = g.cards[cardId];
  if (!card || g.ended || card.negated || isDeferred(g, cardId)) return;
  const auto = automation(catalog, card.index);
  const version = card.enhanced ? "enhanced" : "base";
  const effect = cardEffects(g, cardId);
  const replayId = currentReplay(g);
  if (effect.legacyQueue?.styles.includes(version)) {
    setQueued(g, structuredClone(effect.legacyQueue));
    return;
  }
  // Saved rooms carry their original catalog. New catalogs contain only card
  // metadata, and resolve the revised, typed rules below.
  if (!auto || replayId) {
    const base = queueFace(card.name, "base");
    const enhanced = queueFace(card.name, "enhanced");
    const other = version === "base" ? "enhanced" : "base";
    const shared = base?.choice === enhanced?.choice;
    const saved = effect.answers?.[version] ?? (shared ? effect.answers?.[other] : undefined);
    const { entry, prompt, answers } = prepareQueuedResolution(g, card, saved, rng);
    if (answers) (effect.answers ??= {})[version] = answers;
    if (prompt) {
      const state = play(g);
      if (state.prompt) {
        (state.pendingResolutions ??= []).push({ cardId, queueOnly: true, replayId });
        return;
      }
      state.prompt = { ...prompt, replayId };
      state.locks.flip = true;
    }
    if (entry && replayId) setQueued(g, { ...entry, id: replayId, replayId, styles: [...entry.styles, "duplicateEffect"] });
    else if (entry) setQueued(g, entry);
    else if (replayId) dropQueued(g, replayId);
    else dropQueued(g, card.publicId);
    return;
  }
  const text = queuedOf(auto, card.enhanced);
  if (!text.trim() && !auto?.helpers.some((name) => name.startsWith("queue"))) {
    dropQueued(g, card.publicId);
    return;
  }
  const ctx = scriptContext(g);
  const prepared = prepareScript(text, ctx);
  if (prepared.skip) {
    dropQueued(g, card.publicId);
    return;
  }
  const spoken = prepareScript(broadcastOf(auto, card.enhanced), ctx);
  const styles: QueuedStyle[] = [card.enhanced ? "enhanced" : "base"];
  if (card.category === "Benefit") styles.push("benefit");
  const entry: QueuedEffect = {
    id: card.publicId,
    isProjectEffect: Boolean(auto?.helpers.some((name) => PROJECT_HELPERS.has(name))),
    styles,
    listDisplay: prepared.display,
    broadcastMsg: spoken.skip ? "" : spoken.display,
    helper: primaryHelper(auto),
    effectData: {
      helper: primaryHelper(auto),
      mechanics: fill(
        card.enhanced ? auto?.enhancedMechanics || "" : auto?.baseMechanics || "",
        ctx,
      ),
      instruction: prepared.instruction,
      ...parsedInstruction(primaryHelper(auto), prepared.instruction),
    },
  };
  const saved = effect.answers?.[version];
  if (prepared.prompt?.who === "player" && saved) {
    fillQueuedAnswer(g, entry, prepared.prompt.tokens, saved);
  } else if (prepared.prompt?.who === "player" && !play(g).prompt) {
    play(g).prompt = {
      cardId: card.publicId,
      text: prepared.prompt.text,
      options: prepared.prompt.options,
      selectCount: prepared.prompt.selectCount,
      input: prepared.prompt.input,
      purpose: "fill",
      tokens: prepared.prompt.tokens,
      error: prepared.prompt.error,
    };
    play(g).locks.flip = true;
  }
  if (prepared.prompt?.who === "storyteller") {
    play(g).storytellerPrompts.push({
      cardId: card.publicId,
      text: prepared.prompt.text,
      source: prepared.prompt.source,
    });
  }
  setQueued(g, entry);
}

function setQueued(g: GameState, entry: QueuedEffect) {
  const state = play(g);
  const at = state.queue.findIndex((item) => item.id === entry.id &&
    (entry.replayId || !item.styles.includes("duplicateEffect")));
  if (at >= 0) state.queue[at] = entry;
  else state.queue.push(entry);
}

export function syncQueued(g: GameState, cardId: string, catalog: CatalogCard[]) {
  const card = g.cards[cardId];
  if (!card) return;
  const state = play(g);
  if (card.negated || isDeferred(g, cardId)) {
    dropQueued(g, card.publicId);
    return;
  }
  registerQueued(g, cardId, catalog);
}

export function dropQueued(g: GameState, publicId: string) {
  const state = play(g);
  state.queue = state.queue.filter((item) => item.id !== publicId);
  state.storytellerPrompts = state.storytellerPrompts.filter((prompt) => prompt.cardId !== publicId);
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
    if (card.zone === "slot" && card.up && card.category && !isDeferred(g, card.id)) cats.add(card.category);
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
  const ids: string[] = [];
  const showing = faceUpCategories(g);
  for (const def of catalog) {
    if (def.rarity !== "Rare") continue;
    if (!def.rollTypes[rollType as keyof typeof def.rollTypes]) continue;
    for (let i = 0; i < copies; i++) {
      const id = nextDoomId(g, def.index);
      const matching = g.autoDiscard && !g.play.suspendCategories && def.category !== "" && showing.has(def.category);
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
        categoryRemoved: matching,
      };
      ids.push(id);
    }
  }
  return ids;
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
  if (target === already) return;
  const effect = cardEffects(g, cardId);
  if (target > already) {
    (effect.rareCopies ??= []).push(...addRareCopies(g, catalog, target - already, g.target.rollType));
  } else {
    removeRareCopies(g, effect, already - target, catalog);
  }
  state.doomCopies[cardId] = target;
  redeal(g, rng);
}

function removeRareCopies(g: GameState, effect: CardEffects, count: number, catalog: CatalogCard[]) {
  const ids = effect.rareCopies ?? [];
  const copiesPerSet = catalog.filter((def) => def.rarity === "Rare" && def.rollTypes[g.target.rollType]).length;
  const removed = ids.splice(Math.max(0, ids.length - count * copiesPerSet));
  for (const id of removed) {
    const copy = g.cards[id];
    if (!copy || copy.up || (copy.zone === "discard" && !copy.categoryRemoved)) continue;
    move(g, id, "discard");
    delete g.cards[id];
  }
}

function reconcileRules(g: GameState) {
  const state = play(g);
  const active = Object.values(g.cards).filter((card) =>
    card.zone === "slot" && card.up && !card.negated && !isDeferred(g, card.id));
  state.marginCap = active.some((card) => immediateRule(card)?.kind === "marginCap") ? 0 : null;
  state.suspendCategories = active.some((card) => immediateRule(card)?.kind === "categoryRule");
}

export function reconcileCardEffects(
  g: GameState,
  cardId: string,
  catalog: CatalogCard[] = g.catalog ?? [],
  rng: Rng = Math.random,
) {
  const card = g.cards[cardId];
  if (g.ended || !card) return;
  const state = play(g);
  const effect = cardEffects(g, cardId);
  const rule = immediateRule(card);
  const version = card.zone === "slot" && card.up && !card.negated && !isDeferred(g, cardId)
    ? card.enhanced ? "enhanced" : "base"
    : null;
  if (effect.version === version && effect.completed) return;
  const prior = effect.version;
  effect.version = version;
  effect.completed = true;
  const affected = new Set<string>();
  if (version !== prior) {
    const additive = Boolean(rule);
    for (const id of reverseContributions(g, effect, version && prior && additive ? "base" : undefined)) {
      affected.add(id);
    }
    if (version) {
      const canReplay = (change: EffectContribution) => change.version === version ||
        (version === "enhanced" && additive && change.version === "base");
      const replay = effect.reversed?.filter(canReplay) ?? [];
      effect.reversed = effect.reversed?.filter((change) => !canReplay(change));
      for (const change of replay) {
        if (g.cards[change.cardId]?.zone !== "slot") continue;
        applyCardContribution(g, cardId, change.cardId, change.changes, change.version);
        if ("enhanced" in change.changes || "negated" in change.changes) affected.add(change.cardId);
      }
    }
  }
  const previousCategoryRule = state.suspendCategories;
  reconcileRules(g);
  if (rule?.kind === "board" && rule.action === "replay") {
    reconcileReplays(g, cardId, Boolean(version), affected, catalog, rng);
  }
  if (!version) {
    dropQueued(g, card.publicId);
    const copies = state.doomCopies[cardId] ?? 0;
    if (copies) {
      removeRareCopies(g, effect, copies, catalog);
      delete state.doomCopies[cardId];
    }
    checkCategories(g, rng);
    for (const id of affected) if (id !== cardId) reconcileCardEffects(g, id, catalog, rng);
    return;
  }
  if (rule?.kind === "rareCopies") applyImpendingDoom(g, cardId, catalog, rng);
  if (state.suspendCategories && !previousCategoryRule) {
    checkCategories(g, rng);
    redeal(g, rng);
  } else {
    checkCategories(g, rng);
  }
  const held = !g.ended && (effect.began
    ? applyEffectVersion(g, cardId, catalog, rng)
    : beginInstant(g, cardId, catalog, rng));
  effect.began = true;
  if (!g.ended && !held && card.zone === "slot") {
    state.storytellerPrompts = state.storytellerPrompts.filter((prompt) => prompt.cardId !== card.publicId);
    registerQueued(g, cardId, catalog, rng);
  }
  for (const id of affected) if (id !== cardId) reconcileCardEffects(g, id, catalog, rng);
}

function resolveFlip(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  for (const id of Object.values(g.slots)) {
    const watch = id && g.cards[id];
    if (!watch || id === cardId || !watch.up || watch.negated || isDeferred(g, watch.id) ||
        immediateRule(watch)?.kind !== "flipValue") continue;
    applyCardContribution(g, watch.id, watch.id, { value: watch.value + 1, revalued: true }, "base");
  }
  reconcileCardEffects(g, cardId, catalog, rng);
}

export function resumeDeferred(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  if (g.cards[cardId]?.zone !== "slot" || g.ended) return;
  resolveFlip(g, cardId, catalog, rng);
}

export function settleCardResolutions(g: GameState, catalog: CatalogCard[], rng: Rng) {
  const state = play(g);
  while (!g.ended && !state.prompt && !state.sequence) {
    const pending = state.pendingResolutions?.shift();
    if (!pending) {
      const suspended = state.suspendedSequences?.pop();
      if (!suspended) break;
      state.pendingResolutions = suspended.pending;
      requireFlips(g, suspended.sequence, rng);
      continue;
    }
    const id = pending.cardId;
    if (pending.revalueTargets) {
      const source = g.cards[id];
      if (!source?.up || source.negated || (pending.replayId && !state.replays?.[pending.replayId]?.active)) continue;
      withReplay(g, pending.replayId, () => {
        const enhance = pending.enhanceTarget && g.cards[pending.enhanceTarget];
        if (enhance && enhance.zone === "slot" && enhance.up) {
          applyCardContribution(g, id, enhance.id, { enhanced: true }, "enhanced");
          (state.pendingResolutions ??= []).unshift({ ...pending, enhanceTarget: undefined });
          reconcileCardEffects(g, enhance.id, catalog, rng);
          return;
        }
        for (const target of pending.revalueTargets ?? []) {
          if (g.cards[target]?.up && g.cards[target]?.zone === "slot") {
            applyCardContribution(g, id, target, { value: 0, revalued: true }, "base");
          }
        }
      });
      continue;
    }
    if (pending.replayTargetId) {
      if (!pending.replayId || state.replays?.[pending.replayId]?.active) {
        withReplay(g, pending.replayId, () => repeatResolution(g, id, pending.replayTargetId!, catalog, rng));
      }
      continue;
    }
    if (pending.queueOnly) {
      if (!pending.replayId || state.replays?.[pending.replayId]?.active) {
        withReplay(g, pending.replayId, () => registerQueued(g, id, catalog, rng));
      }
      continue;
    }
    if (pending.enhancedWatch) {
      if (!pending.replayId || state.replays?.[pending.replayId]?.active) {
        withReplay(g, pending.replayId, () => startEnhancedWatch(g, id, rng));
      }
      continue;
    }
    if (pending.reconcileOnly) {
      reconcileCardEffects(g, id, catalog, rng);
      continue;
    }
    state.deferredCards = state.deferredCards?.filter((deferred) => deferred !== id);
    resumeDeferred(g, id, catalog, rng);
  }
  checkAutoEnd(g);
}

export function afterReveal(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  const state = play(g);
  const parent = state.sequence;
  if (state.deferActive) {
    (state.deferredCards ??= []).push(cardId);
    noteInstantFlip(g, cardId, catalog, rng);
    return;
  }
  if (noteInstantFlip(g, cardId, catalog, rng)) {
    settleCardResolutions(g, catalog, rng);
    return;
  }
  if (parent?.kind === "watch" && state.sequence === parent) {
    (state.suspendedSequences ??= []).push({ sequence: parent, pending: state.pendingResolutions ?? [] });
    state.pendingResolutions = [];
    state.sequence = null;
  }
  resolveFlip(g, cardId, catalog, rng);
  settleCardResolutions(g, catalog, rng);
}

export function defer(g: GameState) {
  if (!g.ended) play(g).deferActive = true;
}

export function undefer(g: GameState, catalog = g.catalog ?? [], rng: Rng = Math.random) {
  const state = play(g);
  if (!state.deferActive || g.ended) return;
  state.deferActive = false;
  (state.pendingResolutions ??= []).unshift(...(state.deferredCards ?? []).map((cardId) => ({ cardId })));
  settleCardResolutions(g, catalog, rng);
}

export function afterEnhance(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  reconcileCardEffects(g, cardId, catalog, rng);
}

export function afterNegate(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  reconcileCardEffects(g, cardId, catalog, rng);
}

export function afterDiscard(g: GameState, cardId: string, rng: Rng) {
  const state = play(g);
  state.deferredCards = state.deferredCards?.filter((id) => id !== cardId);
  if (state.cardEffects?.[cardId]?.version === null && state.cardEffects[cardId].completed) {
    checkCategories(g, rng);
    return;
  }
  reconcileCardEffects(g, cardId, g.catalog ?? [], rng);
}

/** Write the player's answer into that card's queue line and broadcast. */
export function answerPlayerPrompt(g: GameState, text: string, rng: Rng = Math.random): boolean {
  const state = play(g);
  const prompt = state.prompt;
  if (!prompt) return false;
  const answer = text.trim();
  if (!answer) return false;
  const answers = answer.split("\n").map((part) => part.trim()).filter(Boolean);
  if (prompt.input !== "text" && (
    answers.length !== prompt.selectCount || new Set(answers).size !== answers.length ||
    answers.some((value) => !prompt.options.some((option) => option.id === value))
  )) return false;
  if (prompt.purpose === "helper") {
    if (!state.helperPrompt || (prompt.input === "text" && /[\r\n]/.test(answer))) return false;
    state.helperPrompt.answer = answer;
    state.prompt = null;
    settleCardResolutions(g, g.catalog ?? [], rng);
    return true;
  }
  if (prompt.purpose === "watch" || prompt.purpose === "board") {
    const applied = answerInstant(g, answer, g.catalog || [], rng);
    if (applied) settleCardResolutions(g, g.catalog ?? [], rng);
    return applied;
  }
  const item = state.queue.find((row) => row.id === (prompt.replayId ?? prompt.cardId));
  const card = Object.values(g.cards).find((candidate) => candidate.publicId === prompt.cardId);
  const catalog = g.catalog ?? [];
  state.prompt = null;
  state.locks.flip = false;
  withReplay(g, prompt.replayId, () => {
    if (card) {
      const effect = cardEffects(g, card.id);
      (effect.answers ??= {})[card.enhanced ? "enhanced" : "base"] = answers;
    }
    if (card && (!automation(catalog, card.index) || prompt.replayId)) {
      registerQueued(g, card.id, catalog, rng);
    } else if (item) {
      fillQueuedAnswer(g, item, prompt.tokens, answers);
    }
  });
  settleCardResolutions(g, catalog, rng);
  return true;
}

function fillQueuedAnswer(g: GameState, item: QueuedEffect, tokens: string[], answers: string[]) {
  const vars = bindAnswers(tokens, answers, [item.listDisplay, item.broadcastMsg || ""]);
  const ctx = scriptContext(g, vars);
  item.listDisplay = fill(item.listDisplay, ctx);
  if (item.broadcastMsg) item.broadcastMsg = fill(item.broadcastMsg, ctx);
  const data: Record<string, unknown> = { ...item.effectData, choice: answers.join(", "), ...vars };
  if (typeof data.mechanics === "string") data.mechanics = fill(data.mechanics, ctx);
  item.effectData = data;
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
    if (item.helper === "queueStake") data.staked = true;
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
