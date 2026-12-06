import type { BoardStep, CatalogCard, GameState, WatchStep } from "./types";
import { checkAutoEnd, currentCardValue, discardCard, faceDownCount, publicCard, refreshBoard, type Rng } from "./game";
import { applyCardContribution, cardEffects, currentReplay, reconcileCardEffects, replayAncestors, withReplay } from "./effects";

import { immediateRule, type ImmediateRule } from "./cardRules";
import { recordCardMotion, recordRandomSelection } from "./motionSteps";

function play(g: GameState) {
  return g.play;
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

function selectRandomCard(g: GameState, pool: string[], rng: Rng, subtext: string): string | undefined {
  const chosen = pool[Math.floor(rng() * pool.length)];
  if (!chosen) return;
  recordRandomSelection(g, pool, chosen, subtext);
  return chosen;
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
      hasEnhancedWatch(g, step.sourceId)) {
    pending.push({ cardId: step.sourceId, enhancedWatch: true, replayId: step.replayId });
  }
  (state.pendingResolutions ??= []).unshift(...pending);
  refreshBoard(g, false, 0, rng);
}

/** Durable continuation for an awaited sequence of confirmed player flips. */
export function requireFlips(g: GameState, step: WatchStep, rng: Rng) {
  if (g.ended) return false;
  const state = play(g);
  step.replayId ??= currentReplay(g);
  state.sequence = step;
  state.locks.endGame = true;
  if (!refreshBoard(g, false, step.need - step.seen.length, rng)) return false;
  // A depleted deck can leave a short request. Complete the choices that are possible.
  step.need = Math.min(step.need, step.seen.length + faceDownCount(g));
  if (step.need > step.seen.length) return true;
  finishWatch(g, step, g.catalog ?? [], rng);
  return false;
}

function hasEnhancedWatch(g: GameState, cardId: string) {
  const rule = immediateRule(g.cards[cardId]);
  return rule?.kind === "flips" && rule.watch.enhancedFollowUp === true;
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
      subtext: step.enhanceKept ? "If you keep it, it will be enhanced before its effects resolve." : "If you keep it, its effects resolve.",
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
  const discardInstruction = selectCount > 1 ? "to discard them." : "to discard it.";
  const keepInstruction = step.enhanceKept ? " The kept card will be enhanced."
    : step.revalueKept === 0 ? " The kept card’s Value becomes zero." : "";
  state.prompt = {
    cardId: publicId(g, step.sourceId),
    text: discard ? "Choose which cards to discard." : "Choose a card.",
    subtext: discard ? `${discardInstruction}${keepInstruction}` : undefined,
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
  if (step.mode === "enhance") applyCardContribution(g, step.sourceId, cardId, { enhanced: true }, "base");
  step.seen.push(cardId);
  if (step.seen.length < step.need) return step.defer;
  if (step.mode === "collect") {
    finishWatch(g, step, catalog, rng);
    return step.defer;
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
  if (step.mode === "zero") {
    (state.pendingResolutions ??= []).push({
      cardId: step.sourceId, replayId: step.replayId, revalueTargets: [...step.seen],
      enhanceTarget: step.enhanceKept ? first : undefined,
    });
  }
  if (step.alsoRandomEnhance) {
    const extra = enhanceRandomCard(g, step.sourceId, [step.sourceId, ...step.seen], catalog, rng);
    cardEffects(g, step.sourceId).enhancedTargets = extra ? [extra] : [];
  }
  const defer = step.defer;
  finishWatch(g, step, catalog, rng);
  return defer;
}

function enhanceRandomCard(
  g: GameState, sourceId: string, excluded: string[], catalog: CatalogCard[], rng: Rng,
  version: "base" | "enhanced" = "enhanced",
) {
  const pool = faceUpIds(g).filter((id) => !excluded.includes(id) && !g.cards[id]?.enhanced);
  const sourceName = g.cards[sourceId]?.name;
  const subtext = sourceName ? `${sourceName} will enhance the chosen card.` : "The chosen card will be enhanced.";
  const id = selectRandomCard(g, pool, rng, subtext);
  if (!id) return;
  applyCardContribution(g, sourceId, id, { enhanced: true }, version);
  if (g.play.sequence || g.play.prompt) (g.play.pendingResolutions ??= []).push({ cardId: id, reconcileOnly: true });
  else reconcileCardEffects(g, id, catalog, rng);
  return id;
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
  const rule = immediateRule(g.cards[step.sourceId]);
  const enhancementVersion = step.continuation || rule?.kind !== "flips"
    ? "enhanced" : rule.watch.enhanceKept ?? "enhanced";
  if (step.mode === "discardOrKeep") {
    const id = step.seen[0];
    if (chosen[0] === "discard" && id) discardCard(g, id, rng, step.sourceId);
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
        discardCard(g, id, rng, step.sourceId);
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

function openBoardPrompt(g: GameState, step: BoardStep, ids: string[], text: string, subtext: string) {
  const state = play(g);
  state.locks.flip = true;
  state.spotlight = ids.map((id) => publicId(g, id));
  state.prompt = {
    cardId: publicId(g, step.sourceId),
    text,
    subtext,
    options: ids.map((id) => ({ id: publicId(g, id), label: g.cards[id]?.name || id })),
    selectCount: 1,
    input: "select",
    purpose: "board",
    tokens: [],
    error: ids.length ? undefined : "There is no card to choose.",
  };
}

function startBoard(g: GameState, cardId: string, action: Extract<ImmediateRule, { kind: "board" }>["action"]) {
  const state = play(g);
  state.locks.endGame = true;
  const step: BoardStep = {
    kind: "board",
    sourceId: cardId,
    phase: action === "replay" ? "again" : "negate",
    enhanceChosen: action !== "gamble",
    extraRandom: action === "gamble",
    chosenId: null,
    replayId: currentReplay(g),
  };
  state.sequence = step;
  const ids = faceUpIds(g);
  if (step.phase === "again") {
    const excluded = new Set(replayAncestors(g, cardId));
    const targets = ids.filter((id) => !excluded.has(id) && !g.cards[id]?.negated);
    if (targets.length) {
      const subtext = g.cards[cardId]?.enhanced ? "to enhance it and resolve its effects again." : "to resolve its effects again.";
      openBoardPrompt(g, step, targets, "Choose a card to resolve again.", subtext);
    }
    else releaseBoard(g);
  } else {
    openBoardPrompt(g, step, ids, "Choose a card to negate.", "to negate its effects.");
  }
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
      (state.pendingResolutions ??= []).push({ cardId: step.sourceId, replayTargetId: id, replayId: step.replayId });
      if (step.enhanceChosen && g.cards[id] && g.cards[step.sourceId]?.enhanced) {
        applyCardContribution(g, step.sourceId, id, { enhanced: true }, "enhanced");
        reconcileCardEffects(g, id, catalog, rng);
      }
    } else releaseBoard(g);
    return true;
  }
  if (step.phase === "negate") {
    const negated = id ? g.cards[id] : undefined;
    if (negated) {
      const floor = currentCardValue(g, negated);
      if (id === step.sourceId) {
        negated.negated = true;
        recordCardMotion(g, "change", negated.id);
      }
      else applyCardContribution(g, step.sourceId, negated.id, { negated: true }, "base");
      reconcileCardEffects(g, negated.id, catalog, rng);
      if (id === step.sourceId || g.ended || g.cards[step.sourceId]?.negated) {
        if (state.sequence === step) releaseBoard(g);
        return true;
      }
      if (state.sequence !== step) return true;
      if (!step.extraRandom) {
        const zeros = faceUpIds(g).filter((cardId) => currentCardValue(g, g.cards[cardId]!) >= floor);
        if (zeros.length) {
          const action = g.cards[step.sourceId]?.enhanced ? "enhance it and reduce" : "reduce";
          step.phase = "zero";
          openBoardPrompt(g, step, zeros, `Choose a card with a Value of at least ${floor}.`, `to ${action} its Value to zero. Its Value must be at least ${floor}.`);
          return true;
        }
      }
    } else {
      releaseBoard(g);
      return true;
    }
    if (step.extraRandom) {
      const wasEnhanced = g.cards[step.sourceId]?.enhanced;
      const first = enhanceRandomCard(g, step.sourceId, [], catalog, rng, "base");
      if (first) cardEffects(g, step.sourceId).baseTargets = [first];
      if (wasEnhanced) {
        const second = enhanceRandomCard(g, step.sourceId, first ? [first] : [], catalog, rng, "enhanced");
        if (second) cardEffects(g, step.sourceId).enhancedTargets = [second];
      }
    }
    releaseBoard(g);
    return true;
  }
  if (id && g.cards[id]) {
    step.chosenId = id;
    cardEffects(g, step.sourceId).baseTargets = [id];
    (state.pendingResolutions ??= []).push({
      cardId: step.sourceId, replayId: step.replayId, revalueTargets: [id],
      enhanceTarget: step.enhanceChosen && g.cards[step.sourceId]?.enhanced ? id : undefined,
    });
  }
  if (state.sequence === step) releaseBoard(g);
  return true;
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
  if (g.play.firstFlipId ? g.play.firstFlipId !== cardId : faceUpIds(g).length > 1) {
    discardCard(g, cardId, rng);
    return;
  }
  if (card.enhanced) {
    applyCardContribution(g, cardId, cardId, { value: -4, revalued: true }, "enhanced");
  }
}

function applyTunnelVision(g: GameState, cardId: string, rng: Rng) {
  const ups = faceUpIds(g);
  const effect = cardEffects(g, cardId);
  if (!effect.baseTargets) {
    const id = selectRandomCard(g, ups, rng, "Tunnel Vision will reduce the chosen card’s Value to zero.");
    effect.baseTargets = id ? [id] : [];
    if (id) applyCardContribution(g, cardId, id, { value: 0, revalued: true }, "base");
  }
  if (!g.cards[cardId]?.enhanced || effect.enhancedTargets) return;
  const value = (id: string) => currentCardValue(g, g.cards[id]!);
  const highest = Math.max(...ups.map(value));
  const pool = ups.filter((id) => value(id) === highest);
  const id = selectRandomCard(g, pool, rng, "Tunnel Vision will reduce one of the highest-Value cards to zero.");
  effect.enhancedTargets = id ? [id] : [];
  if (id) applyCardContribution(g, cardId, id, { value: 0, revalued: true }, "enhanced");
}

export function applyEffectVersion(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng) {
  const card = g.cards[cardId];
  const rule = immediateRule(card);
  if (!card || !rule) return false;
  const effect = cardEffects(g, cardId);
  if (rule.kind === "marginCap" && card.enhanced) checkAutoEnd(g, true);
  if (rule.kind === "randomValue") applyTunnelVision(g, cardId, rng);
  if (rule.kind === "discardSelf") discardCard(g, cardId, rng);
  if (!card.enhanced || effect.contributions?.some((change) => change.version === "enhanced")) return true;

  if (rule.kind === "firstFlip") {
    applyCardContribution(g, cardId, cardId, { value: -4, revalued: true }, "enhanced");
  }
  if (rule.kind === "flips") {
    if (rule.watch.enhancedFollowUp && !effect.enhancedTargets) {
      (play(g).pendingResolutions ??= []).push({ cardId, enhancedWatch: true, replayId: currentReplay(g) });
    }
    if (rule.watch.extraRandom && !effect.enhancedTargets && effect.baseTargets) {
      const extra = enhanceRandomCard(g, cardId, [cardId, ...effect.baseTargets], catalog, rng, "enhanced");
      effect.enhancedTargets = extra ? [extra] : [];
    }
  }
  if (rule.kind === "board" && rule.action === "gamble" && effect.baseTargets && !effect.enhancedTargets) {
    const extra = enhanceRandomCard(g, cardId, effect.baseTargets, catalog, rng, "enhanced");
    effect.enhancedTargets = extra ? [extra] : [];
  }

  const kept = effect.baseTargets?.[0];
  if (kept && g.cards[kept]?.zone === "slot") {
    if (rule.kind === "flips" && rule.watch.zeroKept) {
      applyCardContribution(g, cardId, kept, { value: 0, revalued: true }, "enhanced");
    }
    if ((rule.kind === "flips" && rule.watch.enhanceKept === "enhanced") ||
        (rule.kind === "board" && rule.action !== "gamble")) {
      applyCardContribution(g, cardId, kept, { enhanced: true }, "enhanced");
      reconcileCardEffects(g, kept, catalog, rng);
    }
  }
  return true;
}

/** Run a card's initial board rule, if any. */
export function beginInstant(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng): boolean {
  const card = g.cards[cardId];
  const rule = immediateRule(card);
  if (!card || !rule) return false;
  switch (rule.kind) {
    case "firstFlip":
      applyRockyStart(g, cardId, rng);
      return true;
    case "flips":
      requireFlips(g, {
        kind: "watch", sourceId: cardId, seen: [],
        defer: rule.watch.defer, need: rule.watch.need, mode: rule.watch.mode,
        discardCount: rule.watch.discardCount,
        enhanceKept: rule.watch.enhanceKept === "base" || (card.enhanced && rule.watch.enhanceKept === "enhanced"),
        revalueKept: card.enhanced && rule.watch.zeroKept ? 0 : null,
        alsoRandomEnhance: card.enhanced && rule.watch.extraRandom === true,
      }, rng);
      return true;
    case "board":
      startBoard(g, cardId, rule.action);
      return true;
    default:
      return applyEffectVersion(g, cardId, catalog, rng);
  }
}

/** A later flip while an instant card is still resolving. True means the new card's own effect waits. */
export function noteInstantFlip(g: GameState, cardId: string, catalog: CatalogCard[], rng: Rng): boolean {
  return withReplay(g, g.play.sequence?.replayId, () => noteWatch(g, cardId, catalog, rng));
}

export function answerInstant(g: GameState, answer: string, catalog: CatalogCard[], rng: Rng): boolean {
  const purpose = g.play?.prompt?.purpose;
  return withReplay(g, g.play.sequence?.replayId, () => {
    if (purpose === "watch") return answerWatch(g, answer, catalog, rng);
    if (purpose === "board") return answerBoard(g, answer, catalog, rng);
    return false;
  });
}
