import type { CardInstance, WatchStep } from "./types";

type WatchRule = Pick<WatchStep, "defer" | "need" | "mode" | "discardCount"> & {
  enhanceKept?: "base" | "enhanced";
  zeroKept?: boolean;
  extraRandom?: boolean;
  enhancedFollowUp?: boolean;
};

export type ImmediateRule =
  | { kind: "flips"; watch: WatchRule }
  | { kind: "board"; action: "gamble" | "triage" | "replay" }
  | { kind: "marginCap" | "rareCopies" | "flipValue" | "categoryRule" | "discardSelf" | "firstFlip" | "randomValue" };

// Checked against [CPL] Cards, columns T and AA. Rules use the same durable
// board operations as the room's CCLib commands.
const immediateRules: Readonly<Partial<Record<string, ImmediateRule>>> = {
  Buzzkill: { kind: "marginCap" },
  Faith: { kind: "flips", watch: { defer: true, need: 1, mode: "discardOrKeep", discardCount: 1, enhanceKept: "enhanced" } },
  "Impending Doom": { kind: "rareCopies" },
  "Miles To Go": { kind: "flipValue" },
  Options: { kind: "flips", watch: { defer: true, need: 2, mode: "discard", discardCount: 1, zeroKept: true } },
  Powderkeg: { kind: "flips", watch: { defer: true, need: 1, mode: "enhance", discardCount: 0, extraRandom: true } },
  "Reckless Gamble": { kind: "board", action: "gamble" },
  "Repeat Mistakes": { kind: "categoryRule" },
  Reverie: { kind: "discardSelf" },
  "Ripple Effects": { kind: "flips", watch: { defer: false, need: 2, mode: "zero", discardCount: 0, enhanceKept: "enhanced" } },
  "Rocky Start": { kind: "firstFlip" },
  "The Rule of Three": { kind: "flips", watch: { defer: true, need: 3, mode: "discard", discardCount: 2, enhanceKept: "base", enhancedFollowUp: true } },
  Triage: { kind: "board", action: "triage" },
  "Tunnel Vision": { kind: "randomValue" },
  "Unfinished Business": { kind: "board", action: "replay" },
};

export function immediateRule(card: Pick<CardInstance, "name"> | undefined): ImmediateRule | undefined {
  return card && Object.hasOwn(immediateRules, card.name) ? immediateRules[card.name] : undefined;
}
