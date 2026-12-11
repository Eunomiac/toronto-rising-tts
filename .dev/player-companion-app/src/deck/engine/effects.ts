import type {
  CardEffects,
  CatalogCard,
  GameState,
  PlayState,
  QueuedEffect,
  EffectContribution,
} from "./types";
import { answerInstant, applyEffectVersion, beginInstant, noteInstantFlip, requireFlips, startEnhancedWatch } from "./instant";
import { immediateRule } from "./cardRules";
import { recordCardMotion } from "./motionSteps";
import { queueFace } from "./queueRules";
import { baseAnswersFromEnhancedStakeTwo, prepareQueuedResolution } from "./queuedResolution";
import { newPublicId } from "./rarity";
import {
  checkAutoEnd,
  checkCategories,
  move,
  isDeferred,
  redeal,
  type Rng,
} from "./game";

export function emptyPlay(): PlayState {
  return {
    queue: [],
    locks: { endGame: false, flip: false },
    sequence: null,
    marginCap: null,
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
  recordCardMotion(g, "flash", targetId, sourceId);
  const parentId = currentReplay(g);
  const id = `${parentId ?? g.cards[sourceId]?.publicId}:replay:${target.publicId}`;
  (g.play.replays ??= {})[id] = {
    sourceId, targetId, parentId, active: true,
    effect: { version: target.enhanced ? "enhanced" : "base", began: true, completed: true },
  };
  withReplay(g, id, () => {
    if (immediateRule(target)?.kind === "rareCopies") applyImpendingDoom(g, targetId, catalog, rng);
    if (!beginInstant(g, targetId, catalog, rng)) registerQueued(g, targetId, rng);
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
  const enhancedRule = cards.find((card) => card.up && card.enhanced && !card.negated &&
    !isDeferred(g, card.id) && immediateRule(card)?.kind === "categoryRule");
  const previouslyZeroed = new Set(state.zeroedCategories);
  const seen = new Set<string>();
  state.zeroedCategories = enhancedRule ? cards.flatMap((card) => {
    if (!card.category || isDeferred(g, card.id)) return [];
    if (seen.has(card.category)) return [card.id];
    seen.add(card.category);
    return [];
  }) : [];
  const zeroed = new Set(state.zeroedCategories);
  for (const card of cards) {
    if (zeroed.has(card.id) !== previouslyZeroed.has(card.id)) {
      recordCardMotion(g, "change", card.id, enhancedRule?.id);
    }
  }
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
  if (Object.keys(changes).some((field) => changes[field as keyof CardChanges] !== before[field as keyof CardChanges])) {
    recordCardMotion(g, "change", cardId, sourceId);
  }
}

function reverseContributions(g: GameState, sourceId: string, effect: CardEffects, retainedVersion?: "base") {
  const changes = effect.contributions ?? [];
  const affected = new Set<string>();
  for (const change of [...changes].reverse()) {
    if (change.version === retainedVersion) continue;
    const card = g.cards[change.cardId];
    let changed = false;
    if (card) {
      for (const field of Object.keys(change.changes) as (keyof CardChanges)[]) {
        const state = play(g);
        const later = [...Object.values(state.cardEffects ?? {}), ...Object.values(state.replays ?? {}).map((replay) => replay.effect)]
          .flatMap((other) => other.contributions ?? [])
          .filter((other) => other.cardId === change.cardId && other.order > change.order && field in other.changes)
          .sort((a, b) => a.order - b.order)[0];
        if (later) {
          if (later.before[field] === change.changes[field]) Object.assign(later.before, { [field]: change.before[field] });
        } else if (card[field] === change.changes[field] && card[field] !== change.before[field]) {
          Object.assign(card, { [field]: change.before[field] });
          changed = true;
          if (field === "enhanced" || field === "negated") affected.add(card.id);
        }
      }
    }
    if (changed) recordCardMotion(g, "change", change.cardId, sourceId);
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
    for (const target of reverseContributions(g, sourceId, replay.effect, face && previous && rule ? "base" : undefined)) {
      affected.add(target);
    }
    withReplay(g, id, () => {
      if (rule?.kind === "rareCopies") {
        if (face) applyImpendingDoom(g, replay.targetId, catalog, rng);
        else if (g.play.doomCopies[id]) {
          removeRareCopies(g, replay.effect, g.play.doomCopies[id]!, catalog);
          delete g.play.doomCopies[id];
        }
      }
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
        if (!rule) registerQueued(g, replay.targetId, rng);
        else if (rule.kind !== "rareCopies") applyEffectVersion(g, replay.targetId, catalog, rng);
      } else {
        dropQueued(g, id);
      }
      reconcileReplays(g, replay.targetId, active, affected, catalog, rng);
    });
  }
}

export function registerQueued(g: GameState, cardId: string, rng: Rng = Math.random) {
  const card = g.cards[cardId];
  if (!card || g.ended || card.negated || isDeferred(g, cardId)) return;
  const version = card.enhanced ? "enhanced" : "base";
  const effect = cardEffects(g, cardId);
  const replayId = currentReplay(g);
  const base = queueFace(card.name, "base");
  const enhanced = queueFace(card.name, "enhanced");
  const other = version === "base" ? "enhanced" : "base";
  const shared = base?.choice === enhanced?.choice;
  let saved = effect.answers?.[version] ?? (shared ? effect.answers?.[other] : undefined);
  // In A Bind: unenhance keeps the first stake-dot pick as the base "one PC" stake.
  if (!saved && version === "base" && enhanced?.choice === "stakeTwo" && effect.answers?.enhanced?.length) {
    saved = baseAnswersFromEnhancedStakeTwo(effect.answers.enhanced);
  }
  if (!replayId && !saved && effect.legacyQueue?.styles.includes(version)) {
    // Persisted lines that predate answer tracking already contain the player's
    // choices. Preserve the line when restoring that face.
    setQueued(g, structuredClone(effect.legacyQueue));
    return;
  }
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
  else dropQueued(g, replayId ?? card.publicId);
}

/** Rebuild stake notices saved before these cards could update a Project. */
export function restoreQueuedStakeEffects(g: GameState) {
  if (g.ended || !g.projects.some((project) => project.current)) return false;
  const state = play(g);
  const byPublicId = new Map(Object.values(g.cards).map((card) => [card.publicId, card]));
  let changed = false;
  for (const entry of [...state.queue]) {
    if (!entry.postGame?.notice || entry.postGame.project) continue;
    const replay = entry.replayId ? state.replays?.[entry.replayId] : undefined;
    const card = replay ? g.cards[replay.targetId] : byPublicId.get(entry.id);
    if (!card?.up || card.negated || card.zone !== "slot" || isDeferred(g, card.id)) continue;
    if (entry.replayId && !replay?.active) continue;
    if (queueFace(card.name, card.enhanced ? "enhanced" : "base")?.project?.op !== "addStake") continue;
    if (state.pendingResolutions?.some((item) => item.cardId === card.id && item.replayId === entry.replayId && item.queueOnly)) continue;
    withReplay(g, entry.replayId, () => {
      cardEffects(g, card.id).legacyQueue = undefined;
      registerQueued(g, card.id);
    });
    changed = true;
  }
  return changed;
}

function setQueued(g: GameState, entry: QueuedEffect) {
  const state = play(g);
  const at = state.queue.findIndex((item) => item.id === entry.id &&
    (entry.replayId || !item.styles.includes("duplicateEffect")));
  if (at >= 0) state.queue[at] = entry;
  else state.queue.push(entry);
}

export function dropQueued(g: GameState, publicId: string) {
  const state = play(g);
  state.queue = state.queue.filter((item) => item.id !== publicId);
  state.storytellerPrompts = state.storytellerPrompts.filter((prompt) => prompt.cardId !== publicId);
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
        publicId: newPublicId(),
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
  const source = currentReplay(g) ?? cardId;
  const already = state.doomCopies[source] || 0;
  const target = card.enhanced ? 4 : 2;
  if (target === already) return;
  const effect = cardEffects(g, cardId);
  if (target > already) {
    (effect.rareCopies ??= []).push(...addRareCopies(g, catalog, target - already, g.target.rollType));
  } else {
    removeRareCopies(g, effect, already - target, catalog);
  }
  state.doomCopies[source] = target;
  redeal(g, rng);
}

function removeRareCopies(g: GameState, effect: CardEffects, count: number, catalog: CatalogCard[]) {
  const ids = effect.rareCopies ?? [];
  const copiesPerSet = catalog.filter((def) => def.rarity === "Rare" && def.rollTypes[g.target.rollType]).length;
  const removed = ids.splice(Math.max(0, ids.length - count * copiesPerSet));
  for (const id of removed) {
    const copy = g.cards[id];
    if (!copy || copy.hasFlipped || copy.up || (copy.zone === "discard" && !copy.categoryRemoved)) continue;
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
    for (const id of reverseContributions(g, cardId, effect, version && prior && additive ? "base" : undefined)) {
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
  const isReplayRule = rule?.kind === "board" && rule.action === "replay";
  if (!version) {
    if (isReplayRule) reconcileReplays(g, cardId, false, affected, catalog, rng);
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
  // An upgrade can enhance the saved target before its existing replay changes face.
  if (isReplayRule && !g.ended) reconcileReplays(g, cardId, true, affected, catalog, rng);
  if (!g.ended && !held && card.zone === "slot") {
    state.storytellerPrompts = state.storytellerPrompts.filter((prompt) => prompt.cardId !== card.publicId);
    registerQueued(g, cardId, rng);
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
        withReplay(g, pending.replayId, () => registerQueued(g, id, rng));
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
    answers.length !== prompt.selectCount
    || (!prompt.allowDuplicateSelections && new Set(answers).size !== answers.length)
    || answers.some((value) => !prompt.options.some((option) => option.id === value))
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
  const card = Object.values(g.cards).find((candidate) => candidate.publicId === prompt.cardId);
  const catalog = g.catalog ?? [];
  state.prompt = null;
  state.locks.flip = false;
  withReplay(g, prompt.replayId, () => {
    if (card) {
      const effect = cardEffects(g, card.id);
      (effect.answers ??= {})[card.enhanced ? "enhanced" : "base"] = answers;
    }
    if (card) registerQueued(g, card.id, rng);
  });
  settleCardResolutions(g, catalog, rng);
  return true;
}
