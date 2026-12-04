import { describe, expect, it } from "vitest";
import { confirmEnd, createGame, reveal, toggleEnhance, toggleNegate } from "./game";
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
    expect(g.play.queue[0].broadcastMsg).toBe("");
    expect(g.play.queue[0].styles).toContain("negated");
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
    const g = createGame(target, [filler, rocky], () => 0);
    const first = place(g, 40);
    reveal(g, first.publicId, g.catalog || []);
    const second = Object.values(g.cards).find((c) => c.index === 48 && c.zone !== "discard");
    expect(second).toBeTruthy();
    g.slots[2] = second!.id;
    second!.zone = "slot";
    second!.up = false;
    reveal(g, second!.publicId, g.catalog || []);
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
