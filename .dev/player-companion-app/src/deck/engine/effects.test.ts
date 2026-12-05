import { describe, expect, it } from "vitest";
import { checkAutoEnd, checkCategories, confirmEnd, createGame, discardCard, publicView, refreshBoard, reveal, revalueCard, totals, toggleEnhance, toggleNegate } from "./game";
import { answerPlayerPrompt, applyProjectEffects } from "./effects";
import type { CatalogCard, TargetRoll } from "./types";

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
  automation: {
    helpers: ["queueTracker"],
    isImmediate: false,
    baseImmediate: "",
    enhancedImmediate: "",
    baseQueued: '"A Matter of Pride: Aggravated WP Damage" | Deal one point of aggravated Willpower damage.',
    baseBroadcast: '"A Matter of Pride: Lord Lucien suffers one point of aggravated Willpower damage."',
    enhancedQueued: '"A Matter of Pride (Enhanced): Aggravated WP Damage" | Deal two points.',
    enhancedBroadcast: '"A Matter of Pride (Enhanced): Lord Lucien suffers two points of aggravated Willpower damage."',
    baseMechanics: "",
    enhancedMechanics: "",
  },
});

const filler = card({ index: 40, name: "Powderkeg", rarity: "Very Common" });
const otherRare = card({ index: 3, name: "A Moment of Insight", rarity: "Rare" });
const doom = card({
  index: 28,
  name: "Impending Doom",
  rarity: "Rare",
  automation: {
    helpers: ["cloneRares"],
    isImmediate: true,
    baseImmediate: "Add two copies of each Rare, then redeal face-down cards.",
    enhancedImmediate: "Add two more copies of each Rare, then redeal face-down cards.",
    baseQueued: "",
    baseBroadcast: "",
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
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
  it("registers, replaces, and clears a line without dropping the card value", () => {
    const g = createGame(target, [filler, pride], () => 0);
    const card = place(g, 1);
    reveal(g, card.publicId, g.catalog || []);
    expect(g.play.queue).toHaveLength(1);
    expect(g.play.queue[0].listDisplay).toBe("A Matter of Pride: Aggravated WP Damage");
    expect(g.play.queue[0].broadcastMsg).toMatch(/one point/);
    card.enhanced = true;
    toggleEnhance(g, card.id);
    toggleEnhance(g, card.id);
    expect(g.play.queue).toHaveLength(1);
    expect(g.play.queue[0].listDisplay).toMatch(/Enhanced/);
    expect(g.play.queue[0].broadcastMsg).toMatch(/two points/);
    const value = card.value;
    toggleNegate(g, card.id);
    expect(card.value).toBe(value);
    expect(g.play.queue).toHaveLength(0);
    toggleNegate(g, card.id);
    expect(g.play.queue[0]?.listDisplay).toMatch(/Enhanced/);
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

describe("project effects", () => {
  it("steps the increment and records a rush without moving that project", () => {
    const projects = [
      { id: "p", title: "Watch", die: 8, dieMod: 0, incrementNum: 1, incrementUnit: "Weeks" },
    ];
    const next = applyProjectEffects(projects, [
      {
        id: "a",
        isProjectEffect: true,
        styles: ["base"],
        listDisplay: "Breakthrough",
        helper: "queueProjectMod",
        effectData: { projectId: "p", op: "stepUnit" },
      },
      {
        id: "b",
        isProjectEffect: true,
        styles: ["enhanced"],
        listDisplay: "Crisis",
        helper: "queueRush",
        effectData: { projectId: "p" },
      },
    ]);
    expect(next[0].incrementUnit).toBe("Days");
    expect(next[0].die).toBe(8);
    expect(projects[0].incrementUnit).toBe("Weeks");
  });

  it("applies project changes when the deck ends", () => {
    const g = createGame(target, [filler, pride], () => 0);
    g.projects = [{ id: "p", title: "Watch", die: 4, dieMod: 0, incrementNum: 1, incrementUnit: "Days" }];
    g.play.queue = [
      {
        id: "x",
        isProjectEffect: true,
        styles: ["base"],
        listDisplay: "halve",
        helper: "queueProjectMod",
        effectData: { projectId: "p", op: "halve" },
      },
    ];
    confirmEnd(g);
    expect(g.projects[0].die).toBe(2);
  });
});

const faithText = `• LOCK UNTIL RESOLVED: "End Game"
• DEFER UNTIL RESOLVED: All effects of newly-flipped cards.
• If this card is revealed in Slot #11 or Slot #12, end the game immediately.
• If this is the tenth Complication flipped, deal a face-down Complication into Slot #11.
• When the player flips their next card, prompt them with the option to discard it.
• If there are ten or more Complications face-up on the board, end the game immediately.`;

const faith = card({
  index: 18,
  name: "Faith",
  rarity: "Common",
  value: 0,
  automation: {
    helpers: ["endGame", "forceAvailableCard", "lock", "defer", "promptOnFlip", "discardCard", "enhanceCard", "unlock", "unDefer"],
    isImmediate: true,
    baseImmediate: faithText,
    enhancedImmediate: "• If the player chose to keep the card, Enhance it.",
    baseQueued: "",
    baseBroadcast: "",
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
});

const buzz = card({
  index: 9,
  name: "Buzzkill",
  rarity: "Common",
  value: 0,
  automation: {
    helpers: ["capMargin", "endGame"],
    isImmediate: true,
    baseImmediate: "Cap the adjusted margin of the Deck of Complications game to a maximum of +0.",
    enhancedImmediate: "Cap the adjusted margin to a maximum of +0 AND immediately end the Deck of Complications game.",
    baseQueued: "",
    baseBroadcast: "",
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
});

const ruleOfThree = card({
  ...faith, index: 60, name: "The Rule of Three",
  automation: {
    ...faith.automation!,
    baseImmediate: [
      '• LOCK UNTIL RESOLVED: "End Game"',
      '• DEFER UNTIL RESOLVED: All effects of newly-flipped cards.',
      '• When the player has flipped three cards, prompt them to discard two of them.',
      '• Enhance the card they keep.',
    ].join("\n"),
    enhancedImmediate: "• When the player has flipped two Complications, prompt them to discard one of them.",
  },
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
});

describe("revised queued effects", () => {
  const plain = card({ index: 200, name: "Plain card", rarity: "Very Common" });

  it("queues the Enhanced Willpower damage privately", () => {
    const catalog = [plain, { ...pride, automation: undefined }];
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
    expect(g.play.queue[0]?.postGame?.project).toBeUndefined();
    expect(g.play.queue[0]?.postGame?.notice).toContain("'second'");
    toggleNegate(g, source.id);
    expect(g.play.queue).toHaveLength(0);
    toggleNegate(g, source.id);
    expect(g.play.prompt).toBeNull();
    expect(g.play.queue[0]?.postGame?.notice).toContain("'second'");
  });

  it("reverses a repeated effect independently from the original after a save and reload", () => {
    const unfinished = card({ index: 65, name: "Unfinished Business", rarity: "Rare" });
    const catalog = [plain, { ...pride, automation: undefined }, unfinished];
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
    expect(answerPlayerPrompt(g, flipIds.slice(0, 2).join("\n"), () => 0)).toBe(true);
    expect(survivor.enhanced).toBe(true);
    expect(g.play.queue[0]?.listDisplay).toMatch(/Enhanced/);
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
  automation: {
    helpers: ["discardCard", "revalueCard"],
    isImmediate: true,
    baseImmediate: "• If this is NOT the first Complication flipped by the player, immediately discard it.",
    enhancedImmediate: "• Revalue this Complication to -4.",
    baseQueued: "",
    baseBroadcast: "",
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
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
    expect(g.play.queue[0]?.listDisplay).toBe("A Matter of Pride: Aggravated WP Damage");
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
  automation: {
    helpers: ["getActiveProjects", "promptPlayer", "queueProjectMod"],
    isImmediate: false,
    baseImmediate: "",
    enhancedImmediate: "",
    baseQueued: `**IF there are no active PC Projects**
(Queue nothing.)

**ELSE**
"Breakthrough: Accelerate PC Project" | <PLAYER PROMPT> "Choose a PC Project:" <BUTTON-ROW: Active PC Projects> <THEN> Reduce that Project's increment.`,
    baseBroadcast: `"Breakthrough: <PC> advanced <PROJECT TITLE>."`,
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
});

const bus = card({
  index: 64,
  name: "Under the Bus",
  rarity: "Uncommon",
  automation: {
    helpers: ["getOtherPcs", "promptPlayer", "queueNote"],
    isImmediate: false,
    baseImmediate: "",
    enhancedImmediate: "",
    baseQueued: `"Under the Bus: Complication for a Coterie-Mate" | <PLAYER PROMPT:OTHER PC> "Choose another coterie-mate:" <BUTTON-ROW: Other PCs> <THEN> That coterie-mate draws a Complication.`,
    baseBroadcast: `"Under the Bus: <OTHER PC> will draw a Complication."`,
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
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
    expect(g.play.queue[0]?.listDisplay).toBe("Under the Bus: Complication for a Coterie-Mate");
    expect(g.play.prompt?.input).toBe("select");
    expect(g.play.prompt?.options.map((option) => option.label)).toEqual([
      "Rashid",
      "Aishe",
      "Fomórach",
      "Black Caesar",
    ]);
    answerPlayerPrompt(g, "Rashid");
    expect(g.play.queue[0]?.broadcastMsg).toBe("Under the Bus: Rashid will draw a Complication.");
    expect(g.play.prompt).toBeNull();
  });
});

const guilt = card({
  index: 27,
  name: "Guilt By Association",
  rarity: "Uncommon",
  automation: {
    helpers: ["getStatusAdvantages", "promptPlayer", "queueConditions"],
    isImmediate: false,
    baseImmediate: "",
    enhancedImmediate: "",
    baseQueued: `**IF <PC> has no Status Advantages**
(Queue nothing.)

**IF one Status Advantage is strictly highest**
"Guilt By Association: −1 Status" | Apply Base CONDITION to that Status Advantage.

**IF several Status Advantages are tied for highest**
"Guilt By Association: −1 Status" | <PLAYER PROMPT:STATUSFOCUS> "Which Status Advantage is reduced?" <BUTTON-ROW: <PC>'s tied Status Advantages> <THEN> Apply Base CONDITION to the chosen Advantage.`,
    baseBroadcast: `**IF <PC> has no Status Advantages**
(Broadcast nothing.)

**ELSE**
"Guilt By Association: <PC>'s Status (<STATUSFOCUS>) is reduced by one until the end of Session <SESSION NUM>."`,
    enhancedQueued: "",
    enhancedBroadcast: "",
    baseMechanics: "StatMod:Status:<STATUSFOCUS>:-1",
    enhancedMechanics: "StatMod:Status:<STATUSFOCUS>:-2",
  },
});

const clay = card({
  index: 32,
  name: "Immortal Clay",
  rarity: "Rare",
  automation: {
    helpers: ["getConvictions", "getChronicleTenets", "promptPlayer"],
    isImmediate: false,
    baseImmediate: "",
    enhancedImmediate: "",
    baseQueued: `"Immortal Clay: Discard a Conviction" | <PLAYER PROMPT> "Choose a Conviction to discard:" <DROPDOWN: <PC>'s Convictions>`,
    baseBroadcast: `"Immortal Clay: <PC> discards the Conviction <CONVICTION>."`,
    enhancedQueued: `"Immortal Clay (Enhanced): Discard a Tenet" | <PLAYER PROMPT> "Choose a Chronicle Tenet to discard:" <DROPDOWN: Chronicle Tenets>`,
    enhancedBroadcast: `"Immortal Clay (Enhanced): The Chronicle Tenet <TENET> is discarded."`,
    baseMechanics: "",
    enhancedMechanics: "",
  },
});

const block = card({
  index: 36,
  name: "Mental Block",
  rarity: "Uncommon",
  automation: {
    helpers: ["getDisciplines", "promptPlayer"],
    isImmediate: false,
    baseImmediate: "",
    enhancedImmediate: "",
    baseQueued: `"Mental Block: Blocked Power" | <PLAYER PROMPT> "Choose a Discipline Power you cannot use:" <BUTTON-ROW: <PC>'s Discipline Powers>`,
    baseBroadcast: "",
    enhancedQueued: `"Mental Block (Enhanced): Blocked Discipline" | <PLAYER PROMPT> "Choose a Discipline you cannot use:" <BUTTON-ROW: <PC>'s Disciplines>`,
    enhancedBroadcast: "",
    baseMechanics: "",
    enhancedMechanics: "",
  },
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
    expect(g.play.queue[0]?.listDisplay).toBe("Guilt By Association: −1 Status");
    expect(g.play.queue[0]?.broadcastMsg).toBe(
      "Guilt By Association: Lord Lucien's Status (Clan Malkavian) is reduced by one until the end of Session <SESSION NUM>.",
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
