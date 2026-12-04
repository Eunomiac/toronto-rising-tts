import { describe, expect, it } from "vitest";
import { confirmEnd, createGame, reveal, toggleEnhance, toggleNegate } from "./game";
import { applyProjectEffects } from "./effects";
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
    expect(g.play.queue[0].listDisplay).toMatch(/Aggravated WP Damage/);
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
