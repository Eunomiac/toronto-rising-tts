import { describe, expect, it } from "vitest";
import { checkAutoEnd, checkCategories, createGame, discardCard, publicView, refreshBoard, reveal, revalueCard, totals, toggleEnhance, toggleNegate } from "./game";
import { answerPlayerPrompt, registerQueued, restoreQueuedStakeEffects } from "./effects";
import type { CatalogCard, TargetRoll } from "./types";
import catalogFile from "../../../public/data/catalog.json";
import { immediateRule } from "./cardRules";
import { queueFace } from "./queueRules";
import { prepareQueuedResolution } from "./queuedResolution";
import { recordDeckMove } from "./motionSteps";
import { deckNoticeDrafts } from "../../../worker/storytellerNotices";

it("defines explicit resolution rules for every card in the Companion catalog", () => {
  const missing = catalogFile.cards.filter((definition) => !immediateRule(definition) &&
    !(queueFace(definition.name, "base") && queueFace(definition.name, "enhanced")));
  expect(missing.map(({ name }) => name)).toEqual([]);
});

const rolls = {
  standard: true,
  discipline: true,
  willpowerRoll: true,
  launch: true,
  goal: true,
};

function card(partial: Partial<CatalogCard> & Pick<CatalogCard, "index" | "name" | "rarity">): CatalogCard {
  return {
    category: "",
    value: 1,
    requiresPause: false,
    rollTypes: rolls,
    imageStem: `${partial.index}-${partial.name}`,
    ...partial,
  };
}

const pride = card({
  index: 1,
  name: "A Matter of Pride",
  rarity: "Uncommon",
});

const filler = card({ index: 40, name: "Powderkeg", rarity: "Very Common" });
const otherRare = card({ index: 3, name: "A Moment of Insight", rarity: "Rare" });
const doom = card({
  index: 28,
  name: "Impending Doom",
  rarity: "Rare",
});

const target: TargetRoll = {
  color: "Red",
  rollId: "r1",
  rollType: "standard",
  playerLabel: "Lord Lucien",
  margin: 1,
};

function place(g: ReturnType<typeof createGame>, index: number) {
  const found = Object.values(g.cards).find((c) => c.index === index && c.zone !== "discard");
  if (!found) throw new Error(`missing ${index}`);
  g.slots[1] = found.id;
  found.zone = "slot";
  found.up = false;
  return found;
}

describe("queued effects", () => {
  it("describes Irresistible Opportunity while waiting on a known-project choice (pin 42)", () => {
    const opportunity = card({ index: 33, name: "Irresistible Opportunity", rarity: "Uncommon" });
    const g = createGame({ ...target, rollType: "launch" }, [opportunity, filler], () => 0);
    g.projects = [{
      id: "current", title: "Watch", current: true, ownerKey: "lordLucien", die: 5, dieMod: 0,
      incrementNum: 1, incrementUnit: "weeks",
    }];
    const instance = place(g, opportunity.index);
    const prepared = prepareQueuedResolution(g, instance, undefined, () => 0);
    expect(prepared.prompt || prepared.entry?.helper === "queueNote").toBeTruthy();
    expect(prepared.entry?.listDisplay).not.toBe("Irresistible Opportunity");
    expect(prepared.entry?.listDisplay?.toLowerCase()).toMatch(/hijack|loot/);
    expect(prepared.entry?.broadcastMsg?.toLowerCase()).toMatch(/hijack|loot/);
  });

  it("queues owner and coterie-mate stake for both faces without applying it during play", () => {
    const red = card({ index: 30, name: "In the Red", rarity: "Common" });
    const bind = card({ index: 29, name: "In A Bind", rarity: "Common" });
    const g = createGame({ ...target, rollType: "launch" }, [red, bind], () => 0);
    g.projects = [{
      id: "p1", title: "Watch", current: true, ownerKey: "lordLucien", die: 5, dieMod: 0,
      incrementNum: 1, incrementUnit: "weeks",
    }];
    const redInstance = place(g, red.index);
    expect(prepareQueuedResolution(g, redInstance, undefined, () => 0).entry?.postGame).toEqual({
      project: { id: "p1", op: "addStake", additions: { lordLucien: 1 } }, notice: undefined,
    });
    redInstance.enhanced = true;
    expect(prepareQueuedResolution(g, redInstance, undefined, () => 0).entry?.postGame?.project).toMatchObject({
      additions: { lordLucien: 2 },
    });
    const bindInstance = place(g, bind.index);
    expect(prepareQueuedResolution(g, bindInstance, ["rashid"], () => 0).entry?.postGame?.project).toMatchObject({
      additions: { rashid: 1 },
    });
    bindInstance.enhanced = true;
    const pending = prepareQueuedResolution(g, bindInstance, undefined, () => 0);
    expect(pending.prompt?.options).toHaveLength(4);
    expect(pending.prompt?.selectCount).toBe(2);
    expect(pending.prompt?.rowLabels).toEqual(["First staked dot", "Second staked dot"]);
    expect(pending.prompt?.allowDuplicateSelections).toBe(true);
    expect(pending.entry?.postGame).toBeUndefined();
    expect(prepareQueuedResolution(g, bindInstance, ["rashid", "rashid"], () => 0).entry?.postGame?.project).toMatchObject({
      additions: { rashid: 2 },
    });
    expect(prepareQueuedResolution(g, bindInstance, ["rashid", "aishe"], () => 0).entry?.postGame?.project).toMatchObject({
      additions: { aishe: 1, rashid: 1 },
    });
    // Legacy combo id still resolves.
    expect(prepareQueuedResolution(g, bindInstance, ["rashid+aishe"], () => 0).entry?.postGame?.project).toMatchObject({
      additions: { aishe: 1, rashid: 1 },
    });
    expect(prepareQueuedResolution(g, bindInstance, ["lordLucien", "lordLucien"], () => 0).entry?.postGame?.project).toBeUndefined();
  });

  it("reopens a saved manual stake notice as a choice in an in-progress Project deck", () => {
    const definition = card({ index: 29, name: "In A Bind", rarity: "Common" });
    const g = createGame({ ...target, rollType: "launch" }, [definition, filler], () => 0);
    g.projects = [{
      id: "p1", title: "Watch", current: true, die: 5, dieMod: 0, incrementNum: 1, incrementUnit: "weeks",
    }];
    const instance = place(g, definition.index);
    instance.up = instance.enhanced = true;
    g.play.queue = [{ id: instance.publicId, isProjectEffect: false, styles: ["enhanced"],
      listDisplay: "Other Coterie-Mates Must Stake Two Advantages", helper: "queueNote",
      postGame: { notice: "Record the two-Advantage stake requirement for other coterie-mates." },
    }];
    expect(restoreQueuedStakeEffects(g)).toBe(true);
    expect(restoreQueuedStakeEffects(g)).toBe(false);
    expect(g.play.prompt?.options.some(({ id }) => id === "rashid")).toBe(true);
    expect(g.play.prompt?.selectCount).toBe(2);
    answerPlayerPrompt(g, "rashid\nrashid");
    expect(g.play.queue[0]?.postGame?.project).toMatchObject({ id: "p1", additions: { rashid: 2 } });
  });

  it("keeps the first enhanced stake pick as the base face when In A Bind is unenhanced", () => {
    const definition = card({ index: 29, name: "In A Bind", rarity: "Common" });
    const g = createGame({ ...target, rollType: "launch" }, [definition, filler], () => 0);
    g.projects = [{
      id: "p1", title: "Watch", current: true, ownerKey: "lordLucien", die: 5, dieMod: 0,
      incrementNum: 1, incrementUnit: "weeks",
    }];
    const instance = place(g, definition.index);
    instance.up = instance.enhanced = true;
    registerQueued(g, instance.id, () => 0);
    expect(g.play.prompt?.selectCount).toBe(2);
    expect(answerPlayerPrompt(g, "rashid\naishe")).toBe(true);
    expect(g.play.queue[0]?.postGame?.project).toMatchObject({ additions: { rashid: 1, aishe: 1 } });
    instance.enhanced = false;
    registerQueued(g, instance.id, () => 0);
    expect(g.play.queue[0]?.styles).toContain("base");
    expect(g.play.queue[0]?.postGame?.project).toMatchObject({ additions: { rashid: 1 } });
    expect(g.play.prompt).toBeNull();
  });

  it("registers, replaces, and clears a line without dropping the card value", () => {
    const g = createGame(target, [filler, pride], () => 0);
    const card = place(g, 1);
    reveal(g, card.publicId, g.catalog || []);
    expect(g.play.queue).toHaveLength(1);
    expect(g.play.queue[0].listDisplay).toBe("Suffer Aggravated Willpower Damage");
    expect(g.play.queue[0].broadcastMsg).toMatch(/one point/);
    card.enhanced = true;
    toggleEnhance(g, card.id);
    toggleEnhance(g, card.id);
    expect(g.play.queue).toHaveLength(1);
    expect(g.play.queue[0].styles).toContain("enhanced");
    expect(g.play.queue[0].broadcastMsg).toMatch(/two points/);
    const value = card.value;
    toggleNegate(g, card.id);
    expect(card.value).toBe(value);
    expect(g.play.queue).toHaveLength(0);
    toggleNegate(g, card.id);
    expect(g.play.queue[0]?.styles).toContain("enhanced");
  });
});

describe("Impending Doom", () => {
  it("adds two of each rare and redeals face-down cards once", () => {
    const g = createGame(target, [filler, otherRare, doom], () => 0);
    const before = Object.keys(g.cards).length;
    const card = place(g, 28);
    reveal(g, card.publicId, g.catalog || []);
    const added = Object.keys(g.cards).length - before;
    expect(added).toBe(4);
    expect(g.play.doomCopies[card.id]).toBe(2);
    expect(Object.values(g.cards).filter((c) => c.zone === "slot" && !c.up).length).toBeGreaterThan(0);
  });

  it("adds four copies in one redeal when the card is already enhanced", () => {
    const g = createGame(target, [filler, otherRare, doom], () => 0);
    const before = Object.keys(g.cards).length;
    const card = place(g, 28);
    card.enhanced = true;
    reveal(g, card.publicId, g.catalog || []);
    expect(Object.keys(g.cards).length - before).toBe(8);
    expect(g.play.doomCopies[card.id]).toBe(4);
  });

  it("adds the second pair when the card is enhanced afterwards", () => {
    const g = createGame(target, [filler, otherRare, doom], () => 0);
    const card = place(g, 28);
    reveal(g, card.publicId, g.catalog || []);
    const mid = Object.keys(g.cards).length;
    toggleEnhance(g, card.id);
    expect(g.play.doomCopies[card.id]).toBe(4);
    expect(Object.keys(g.cards).length - mid).toBe(4);
  });
});

const faith = card({
  index: 18,
  name: "Faith",
  rarity: "Common",
  value: 0,
});

const buzz = card({
  index: 9,
  name: "Buzzkill",
  rarity: "Common",
  value: 0,
});

const ruleOfThree = card({
  ...faith, index: 60, name: "The Rule of Three",
});

function putInSlot(g: ReturnType<typeof createGame>, index: number, slot: number) {
  const next = Object.values(g.cards).find((candidate) => candidate.index === index && candidate.zone === "deck")!;
  expect(next).toBeDefined();
  const previous = g.slots[slot];
  if (previous) g.cards[previous].zone = "deck";
  g.slots[slot] = next.id;
  next.zone = "slot";
  return next;
}

describe("revised immediate card rules", () => {
  const tunnel = card({ index: 63, name: "Tunnel Vision", rarity: "Rare" });
  const low = card({ index: 200, name: "Low value", value: 2, rarity: "Very Common" });
  const high = card({ index: 201, name: "High value", value: 5, rarity: "Very Common" });

  it("applies Tunnel Vision to both targets and reverses only the Enhanced revalue", () => {
    const g = createGame(target, [tunnel, low, high], () => 0);
    const random = putInSlot(g, low.index, 1);
    const highest = putInSlot(g, high.index, 2);
    const source = putInSlot(g, tunnel.index, 3);
    reveal(g, random.publicId, g.catalog!);
    reveal(g, highest.publicId, g.catalog!);
    g.enhanceNext = true;
    reveal(g, source.publicId, g.catalog!, () => 0);
    expect([random.value, highest.value]).toEqual([0, 0]);
    toggleEnhance(g, source.id);
    expect([random.value, highest.value]).toEqual([0, 5]);
    toggleNegate(g, source.id);
    expect([random.value, highest.value]).toEqual([2, 5]);
    toggleNegate(g, source.id);
    expect([random.value, highest.value]).toEqual([0, 5]);
    toggleEnhance(g, source.id);
    expect([random.value, highest.value]).toEqual([0, 0]);
  });

  it.each([false, true])("discards Reverie on resolution with enhanced = %s", (enhanced) => {
    const reverie = card({ index: 46, name: "Reverie", rarity: "Rare" });
    const g = createGame(target, [reverie, low, high, { ...low, index: 202 }], () => 0);
    const source = putInSlot(g, reverie.index, 1);
    g.enhanceNext = enhanced;
    reveal(g, source.publicId, g.catalog!);
    expect(source.zone).toBe("discard");
    expect(g.slots[1]).not.toBe(source.id);
    expect(g.play.queue).toEqual([]);
  });

  it.each([false, true])("uses the negated card’s Value to filter Triage with enhanced = %s", (enhanced) => {
    const triage = card({ index: 62, name: "Triage", rarity: "Rare" });
    const catalog = [triage, low, high];
    const g = createGame(target, catalog, () => 0);
    const tooLow = putInSlot(g, low.index, 1);
    const negated = putInSlot(g, high.index, 2);
    const same = putInSlot(g, high.index, 3);
    const eligible = putInSlot(g, high.index, 4);
    const source = putInSlot(g, triage.index, 5);
    reveal(g, tooLow.publicId, catalog);
    reveal(g, negated.publicId, catalog);
    reveal(g, same.publicId, catalog);
    reveal(g, eligible.publicId, catalog);
    expect(revalueCard(g, negated.id, 4)).toBe(true);
    expect(revalueCard(g, same.id, 4)).toBe(true);
    g.enhanceNext = enhanced;
    reveal(g, source.publicId, catalog);
    expect(g.play.prompt?.subtext).toBe("to negate its effects.");
    expect(answerPlayerPrompt(g, negated.publicId)).toBe(true);
    expect(g.play.prompt?.options.map(({ id }) => id)).toEqual([negated.publicId, same.publicId, eligible.publicId]);
    expect(g.play.prompt?.subtext).toContain("Value must be at least 4");
    expect(answerPlayerPrompt(g, tooLow.publicId)).toBe(false);
    expect(answerPlayerPrompt(g, eligible.publicId)).toBe(true);
    expect(eligible.value).toBe(0);
    expect(eligible.enhanced).toBe(enhanced);
  });

  it("adds the Enhanced effect to a saved Tunnel Vision replay without replaying it again", () => {
    const unfinished = card({ index: 65, name: "Unfinished Business", rarity: "Rare" });
    const catalog = [tunnel, low, high, unfinished];
    const g = createGame(target, catalog, () => 0);
    const random = putInSlot(g, low.index, 1);
    const highest = putInSlot(g, high.index, 2);
    const original = putInSlot(g, tunnel.index, 3);
    const source = putInSlot(g, unfinished.index, 4);
    for (const played of [random, highest, original, source]) {
      expect(reveal(g, played.publicId, catalog, () => 0).ok).toBe(true);
    }
    expect(answerPlayerPrompt(g, original.publicId, () => 0)).toBe(true);
    const replay = Object.values(g.play.replays ?? {})[0]!;
    expect(replay.effect.version).toBe("base");
    expect(replay.effect.contributions?.map(({ version }) => version)).toEqual(["base"]);

    const upgrade = recordDeckMove(g, () => toggleEnhance(g, source.id));
    expect(Object.values(g.play.replays ?? {})).toEqual([replay]);
    expect(upgrade.steps.some((step) => step.kind === "flash")).toBe(false);
    expect(replay.effect.version).toBe("enhanced");
    expect(replay.effect.contributions?.map(({ version }) => version)).toEqual(["base", "enhanced"]);

    toggleEnhance(g, source.id);
    expect(replay.effect.version).toBe("base");
    expect(replay.effect.contributions?.map(({ version }) => version)).toEqual(["base"]);
    expect(highest.value).toBe(5);
  });
});

describe("revised queued effects", () => {
  const plain = card({ index: 200, name: "Plain card", rarity: "Very Common" });

  it("queues Exhausted with the Condition Base Description, not the broadcast", () => {
    const exhausted = card({ index: 17, name: "Exhausted", rarity: "Common" });
    const g = createGame(target, [exhausted, filler], () => 0);
    g.sheet = { status: [], convictions: [], tenets: [], disciplines: [], sessionNum: 6 };
    reveal(g, place(g, exhausted.index).publicId, g.catalog!);
    expect(g.play.queue[0]).toMatchObject({
      helper: "queueConditions",
      broadcastMsg: "Lord Lucien's Willpower refresh equals the lower of their Resolve or Composure until the end of Session Eight.",
      effectData: {
        description: "Your Willpower refresh equals the LOWEST of your Resolve or Composure.",
        endsAtSession: 8,
      },
    });
  });

  it("queues a timed suppression when Prolonged Absence chooses a Minor benefit", () => {
    const source = card({ index: 42, name: "Prolonged Absence", rarity: "Rare" });
    const g = createGame(target, [plain, source], () => 0);
    g.sheet = { status: [], convictions: [], tenets: [], disciplines: [], sessionNum: 5,
      domainBenefits: [{ id: "Parkdale", label: "Parkdale", tier: "minor" }] };
    reveal(g, place(g, source.index).publicId, g.catalog!);
    expect(g.play.queue[0]).toMatchObject({
      helper: "queueConditions",
      broadcastMsg: "Lord Lucien's Domain Control benefit in Parkdale is suppressed until the end of Session Seven.",
      effectData: { endsAtSession: 7, domainControl: { district: "Parkdale" } },
    });
  });

  it("queues the Enhanced Willpower damage privately", () => {
    const catalog = [plain, pride];
    const g = createGame(target, catalog, () => 0);
    const source = place(g, pride.index);
    g.enhanceNext = true;
    reveal(g, source.publicId, catalog);
    expect(g.play.queue[0]).toMatchObject({
      helper: "queueTracker",
      effectData: { tracker: "willpower", amount: 2, damageType: "aggravated" },
    });
    expect(publicView(g).queue[0]).not.toHaveProperty("effectData");
  });

  it("reuses Crisis Management's chosen Project across enhancement and negation", () => {
    const crisis = card({ index: 14, name: "Crisis Management", rarity: "Rare" });
    const catalog = [plain, crisis];
    const g = createGame(target, catalog, () => 0);
    g.projects = ["first", "second"].map((id) => ({
      id, title: id, owner: "Rashid", die: 5, dieMod: 0, incrementNum: 1, incrementUnit: "Days",
    }));
    const source = place(g, crisis.index);
    reveal(g, source.publicId, catalog);
    expect(answerPlayerPrompt(g, "second")).toBe(true);
    expect(g.play.queue[0]?.postGame).toMatchObject({
      project: { id: "second", op: "halveDie" },
      notice: expect.stringContaining("'second'"),
    });
    toggleEnhance(g, source.id);
    expect(g.play.queue[0]?.postGame?.project).toMatchObject({ id: "second", op: "unlockRush" });
    expect(g.play.queue[0]?.postGame?.notice).toContain("'second'");
    toggleNegate(g, source.id);
    expect(g.play.queue).toHaveLength(0);
    toggleNegate(g, source.id);
    expect(g.play.prompt).toBeNull();
    expect(g.play.queue[0]?.postGame?.notice).toContain("'second'");
  });

  it("reverses a repeated effect independently from the original after a save and reload", () => {
    const unfinished = card({ index: 65, name: "Unfinished Business", rarity: "Rare" });
    const catalog = [plain, pride, unfinished];
    let g = createGame(target, catalog, () => 0.4);
    const original = place(g, pride.index);
    const repeat = putInSlot(g, unfinished.index, 2);
    reveal(g, original.publicId, catalog);
    reveal(g, repeat.publicId, catalog);
    expect(answerPlayerPrompt(g, original.publicId)).toBe(true);
    expect(g.play.queue.map((entry) => entry.effectData?.amount)).toEqual([1, 1]);
    g = JSON.parse(JSON.stringify(g)) as typeof g;
    toggleNegate(g, repeat.id);
    expect(g.play.queue.map((entry) => entry.id)).toEqual([original.publicId]);
    toggleNegate(g, repeat.id);
    expect(g.play.queue.map((entry) => entry.effectData?.amount)).toEqual([1, 1]);
  });
});

describe("board refresh and automatic sealing", () => {
  const plainCards = [10, 11, 12, 13].map((index) => card({ index, name: "Plain card", rarity: "Very Common" }));

  it("presents a Powderkeg flip on its base face before the enhancement, with both card slots identified", () => {
    const catalog = [...plainCards, filler, pride];
    const g = createGame(target, catalog, () => 0);
    const source = putInSlot(g, filler.index, 1);
    const targetCard = putInSlot(g, pride.index, 2);
    reveal(g, source.publicId, catalog);
    const { steps } = recordDeckMove(g, () => reveal(g, targetCard.publicId, catalog));
    expect(steps).toMatchObject([
      { kind: "reveal", card: { slot: 2, up: true, enhanced: false } },
      { kind: "change", source: 1, card: { slot: 2, up: true, enhanced: true } },
    ]);
  });

  it("deals only the needed ghost slots and keeps those slots in board refreshes", () => {
    const g = createGame(target, plainCards, () => 0);
    expect(g.slots[11]).toBeUndefined();
    refreshBoard(g, false, 11, () => 0);
    expect(g.slots[11]).toBeDefined();
    expect(g.slots[12]).toBeUndefined();
    refreshBoard(g, true, 0, () => 0);
    expect(g.slots[11]).toBeDefined();
    expect(g.slots[12]).toBeUndefined();
  });

  it("waits for the tenth card's required flips and resolves only the survivor", () => {
    const g = createGame(target, [...plainCards, pride, ruleOfThree], () => 0.25);
    for (let slot = 1; slot <= 9; slot++) g.cards[g.slots[slot]!].up = true;
    const source = putInSlot(g, 60, 10);
    expect(reveal(g, source.publicId, g.catalog!, () => 0.5).ok).toBe(true);
    expect(checkAutoEnd(g)).toBe(true);
    expect([11, 12, 13].every((slot) => g.slots[slot])).toBe(true);
    expect(g.slots[14]).toBeUndefined();
    const survivor = putInSlot(g, 1, 13);
    const initial = totals(g);
    const flipIds = [11, 12, 13].map((slot) => g.cards[g.slots[slot]!].publicId);
    for (const id of flipIds) expect(reveal(g, id, g.catalog!, () => 0).ok).toBe(true);
    expect(g.play.prompt?.selectCount).toBe(2);
    expect(totals(g)).toEqual(initial);
    expect(g.play.queue).toHaveLength(0);
    expect(g.ended).toBe(false);
    const { result, steps } = recordDeckMove(g, () => answerPlayerPrompt(g, flipIds.slice(0, 2).join("\n"), () => 0));
    expect(result).toBe(true);
    const discards = steps.flatMap((step) => step.kind === "discard" ? [step.slot] : []);
    expect(discards).toEqual([11, 12]);
    for (const slot of discards) {
      expect(steps.findIndex((step) => step.kind === "deal" && step.cards.some((dealt) => dealt.slot === slot)))
        .toBeGreaterThan(steps.findIndex((step) => step.kind === "discard" && step.slot === slot));
    }
    expect(survivor.enhanced).toBe(true);
    expect(g.play.queue[0]?.styles).toContain("enhanced");
    expect(g.ended).toBe(true);
  });

  it("seals immediately when an outstanding request would need slot 15", () => {
    const g = createGame(target, [...plainCards, ruleOfThree], () => 0);
    for (let slot = 1; slot <= 13; slot++) {
      if (!g.slots[slot]) putInSlot(g, 11, slot);
      g.cards[g.slots[slot]!].up = true;
    }
    const source = putInSlot(g, 60, 14);
    expect(reveal(g, source.publicId, g.catalog!, () => 0).ok).toBe(true);
    expect(g.ended).toBe(true);
    expect(g.play.sequence).toBeNull();
    expect(g.play.prompt).toBeNull();
    expect(g.slots[15]).toBeUndefined();
  });

  it("settles an enhanced follow-up before treating ten face-up cards as a natural end", () => {
    const g = createGame(target, [...plainCards, ruleOfThree], () => 0);
    for (let slot = 1; slot <= 9; slot++) g.cards[g.slots[slot]!].up = true;
    const source = putInSlot(g, 60, 10);
    g.enhanceNext = true;
    reveal(g, source.publicId, g.catalog!, () => 0);
    const first = [11, 12, 13].map((slot) => g.cards[g.slots[slot]!].publicId);
    for (const id of first) reveal(g, id, g.catalog!, () => 0);
    answerPlayerPrompt(g, first.slice(0, 2).join("\n"), () => 0);
    expect(g.ended).toBe(false);
    expect(g.play.sequence).toMatchObject({ kind: "watch", continuation: true, need: 2 });
    const next = [11, 12].map((slot) => g.cards[g.slots[slot]!].publicId);
    for (const id of next) reveal(g, id, g.catalog!, () => 0);
    expect(g.ended).toBe(false);
    answerPlayerPrompt(g, next[0]!, () => 0);
    expect(g.ended).toBe(true);
  });

  it("recycles uncategorized discards at exactly 20 and retains categorized discards", () => {
    const g = createGame(target, [...plainCards, pride, ruleOfThree], () => 0);
    const deck = Object.values(g.cards).filter((c) => c.zone === "deck");
    expect(deck.length).toBeGreaterThan(20);
    for (const candidate of deck.slice(20)) {
      candidate.zone = "discard";
      candidate.category = "Consequence";
    }
    const uncategorized = deck.at(-1)!;
    uncategorized.category = "";
    refreshBoard(g, false, 0, () => 0);
    expect(uncategorized.zone).toBe("deck");
    expect(deck[20]?.zone).toBe("discard");
  });

  it("only returns category exclusions when a face-up category leaves the board", () => {
    const g = createGame(target, [filler, pride, ruleOfThree], () => 0);
    const category = "Consequence";
    const active = g.cards[g.slots[1]!]!;
    const excluded = g.cards[g.slots[2]!]!;
    const explicitlyDiscarded = Object.values(g.cards).find((c) => c.zone === "deck")!;
    for (const c of [active, excluded, explicitlyDiscarded]) c.category = category;
    explicitlyDiscarded.zone = "discard";
    active.up = true;
    checkCategories(g, () => 0);
    expect(excluded).toMatchObject({ zone: "discard", categoryRemoved: true });
    discardCard(g, active.id, () => 0);
    expect(excluded.zone).not.toBe("discard");
    expect(explicitlyDiscarded.zone).toBe("discard");
    expect(active.zone).toBe("discard");
  });

  it("clears an X card to an explicit zero overlay", () => {
    const g = createGame(target, [filler, pride], () => 0);
    const selected = g.cards[g.slots[1]!]!;
    Object.assign(selected, { up: true, printedValue: "X" });
    expect(revalueCard(g, selected.id, 2)).toBe(true);
    expect(revalueCard(g, selected.id, null)).toBe(true);
    expect(selected).toMatchObject({ value: 0, revalued: true });
  });
});

const rocky = card({
  index: 48,
  name: "Rocky Start",
  rarity: "Common",
  value: 1,
});

describe("instant cards", () => {
  it("locks the end of the game when Faith is flipped and asks before the next card resolves", () => {
    const g = createGame(target, [filler, faith, pride], () => 0);
    const opened = place(g, 18);
    reveal(g, opened.publicId, g.catalog || []);
    expect(g.play.locks.endGame).toBe(true);
    expect(g.play.queue).toHaveLength(0);
    const next = Object.values(g.cards).find((c) => c.index === 1);
    expect(next).toBeTruthy();
    for (let i = 1; i <= 10; i++) if (g.slots[i] === next!.id) g.slots[i] = undefined;
    g.slots[2] = next!.id;
    next!.zone = "slot";
    next!.up = false;
    reveal(g, next!.publicId, g.catalog || []);
    expect(g.play.prompt?.input).toBe("choice");
    expect(g.play.queue).toHaveLength(0);
    answerPlayerPrompt(g, "keep");
    expect(g.play.prompt).toBeNull();
    expect(g.play.queue[0]?.listDisplay).toBe("Suffer Aggravated Willpower Damage");
    expect(g.play.locks.endGame).toBe(false);
  });

  it("caps the margin when Buzzkill is flipped", () => {
    const g = createGame(target, [filler, buzz], () => 0);
    const opened = place(g, 9);
    reveal(g, opened.publicId, g.catalog || []);
    expect(g.play.marginCap).toBe(0);
    expect(g.ended).toBe(false);
  });

  it("discards Rocky Start when it is not the first card", () => {
    const spares = [90, 91].map((index) => ({ ...filler, index }));
    const g = createGame(target, [filler, rocky, ...spares], () => 0);
    const first = place(g, 40);
    reveal(g, first.publicId, g.catalog || []);
    const second = Object.values(g.cards).find((c) => c.index === 48 && c.zone !== "discard");
    expect(second).toBeTruthy();
    g.slots[2] = second!.id;
    second!.zone = "slot";
    second!.up = false;
    reveal(g, second!.publicId, g.catalog || [], () => 0);
    expect(second!.zone).toBe("discard");
  });
});

const breakthrough = card({
  index: 8,
  name: "Breakthrough",
  rarity: "Uncommon",
});

const bus = card({
  index: 64,
  name: "Under the Bus",
  rarity: "Uncommon",
});

describe("queue text", () => {
  it("queues nothing when a project card has no projects", () => {
    const g = createGame(target, [filler, breakthrough], () => 0);
    const opened = place(g, 8);
    reveal(g, opened.publicId, g.catalog || []);
    expect(g.play.queue).toHaveLength(0);
    expect(g.play.prompt).toBeNull();
  });

  it("asks for a coterie-mate from the other four characters", () => {
    const g = createGame(target, [filler, bus], () => 0);
    const opened = place(g, 64);
    reveal(g, opened.publicId, g.catalog || []);
    expect(g.play.queue[0]?.listDisplay).toBe(
      "Their player draws and resolves a Complication with Value zero.",
    );
    expect(g.play.prompt?.input).toBe("select");
    expect(g.play.prompt?.subtext).toBe("Their player draws and resolves a Complication with Value zero.");
    expect(g.play.prompt?.options.map((option) => option.label)).toEqual([
      "Rashid",
      "Aishe",
      "Fomórach",
      "Black Caesar",
    ]);
    answerPlayerPrompt(g, "rashid");
    expect(g.play.queue[0]?.broadcastMsg).toBe("Rashid will draw and resolve a zero-value Complication in Tabletop Simulator.");
    expect(deckNoticeDrafts(g)[0]?.text).toBe("Have Rashid draw and resolve a zero-value Base Complication in Tabletop Simulator.");
    expect(g.play.prompt).toBeNull();

    const oldEntry = g.play.queue[0]!;
    oldEntry.postGame = { notice: "Have the selected coterie-mate draw and resolve a zero-value Base Complication." };
    expect(deckNoticeDrafts(g)[0]?.text).toBe("Have Rashid draw and resolve a zero-value Base Complication.");
  });
});

const guilt = card({
  index: 27,
  name: "Guilt By Association",
  rarity: "Uncommon",
});

const clay = card({
  index: 32,
  name: "Immortal Clay",
  rarity: "Rare",
});

const block = card({
  index: 36,
  name: "Mental Block",
  rarity: "Uncommon",
});

describe("character lists", () => {
  it("applies the strictly highest Status focus without asking", () => {
    const g = createGame(target, [filler, guilt], () => 0);
    g.sheet = {
      status: [
        { focus: "Camarilla", label: "Status (Camarilla)", dots: 4 },
        { focus: "Clan Malkavian", label: "Status (Clan Malkavian)", dots: 5 },
      ],
      convictions: [],
      tenets: [],
      disciplines: [],
    };
    const opened = place(g, 27);
    reveal(g, opened.publicId, g.catalog || []);
    expect(g.play.prompt).toBeNull();
    expect(g.play.queue[0]?.listDisplay).toBe("−1 Status: Clan Malkavian");
    expect(g.play.queue[0]?.broadcastMsg).toBe(
      "Lord Lucien's Status (Clan Malkavian) is reduced by one until the end of the Session after next.",
    );
    expect(g.play.queue[0]?.effectData?.mechanics).toBe("StatMod:Status:Clan Malkavian:-1");
  });

  it("asks which tied Status focus to reduce", () => {
    const g = createGame(target, [filler, guilt], () => 0);
    g.sheet = {
      status: [
        { focus: "Camarilla", label: "Status (Camarilla)", dots: 3 },
        { focus: "Clan Tremere", label: "Status (Clan Tremere)", dots: 3 },
      ],
      convictions: [],
      tenets: [],
      disciplines: [],
    };
    const opened = place(g, 27);
    reveal(g, opened.publicId, g.catalog || []);
    expect(g.play.prompt?.options.map((option) => option.label)).toEqual(["Camarilla", "Clan Tremere"]);
    answerPlayerPrompt(g, "Clan Tremere");
    expect(g.play.queue[0]?.broadcastMsg).toContain("Status (Clan Tremere)");
    expect(g.play.queue[0]?.effectData?.mechanics).toBe("StatMod:Status:Clan Tremere:-1");
    toggleNegate(g, opened.id);
    expect(g.play.queue).toHaveLength(0);
    toggleNegate(g, opened.id);
    expect(g.play.prompt).toBeNull();
    expect(g.play.queue[0]?.effectData?.mechanics).toBe("StatMod:Status:Clan Tremere:-1");
  });

  it("offers the character's convictions, tenets, and disciplines", () => {
    const g = createGame(target, [filler, clay, block], () => 0);
    g.sheet = {
      status: [],
      convictions: ["Keep Every Door Open", "Keep Everyone Guessing"],
      tenets: ["Toronto Must Rise", "The Prince Must Be Respected"],
      disciplines: [
        { name: "Auspex", powers: ["Heightened Senses", "Premonition"] },
        { name: "Dominate", powers: ["Cloud Memory"] },
      ],
    };
    const conviction = place(g, 32);
    reveal(g, conviction.publicId, g.catalog || []);
    expect(g.play.prompt?.options.map((option) => option.label)).toEqual([
      "Keep Every Door Open",
      "Keep Everyone Guessing",
    ]);
    answerPlayerPrompt(g, "Keep Every Door Open");

    const power = place(g, 36);
    reveal(g, power.publicId, g.catalog || []);
    expect(g.play.prompt?.options.map((option) => option.label)).toEqual([
      "Heightened Senses",
      "Premonition",
      "Cloud Memory",
    ]);

    const tenets = createGame(target, [filler, clay], () => 0);
    tenets.sheet = g.sheet;
    tenets.enhanceNext = true;
    const tenet = place(tenets, 32);
    reveal(tenets, tenet.publicId, tenets.catalog || []);
    expect(tenets.play.prompt?.options.map((option) => option.label)).toEqual([
      "Toronto Must Rise",
      "The Prince Must Be Respected",
    ]);

    const enhanced = createGame(target, [filler, block], () => 0);
    enhanced.sheet = g.sheet;
    enhanced.enhanceNext = true;
    const discipline = place(enhanced, 36);
    reveal(enhanced, discipline.publicId, enhanced.catalog || []);
    expect(enhanced.play.prompt?.options.map((option) => option.label)).toEqual(["Auspex", "Dominate"]);
  });
});
