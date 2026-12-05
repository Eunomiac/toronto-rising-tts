import type { DeckSheet } from "./sheet";

export type RollType =
  | "launch"
  | "goal"
  | "standard"
  | "willpowerRoll"
  | "discipline";

export type Rarity = "Very Common" | "Common" | "Uncommon" | "Rare";

export type GameMode = "stop" | "select" | "confirm" | "ended";

export type Zone = "deck" | "discard" | "slot";

export interface RollTypes {
  standard: boolean;
  discipline: boolean;
  willpowerRoll: boolean;
  launch: boolean;
  goal: boolean;
}

export interface CardAutomation {
  helpers: string[];
  isImmediate: boolean;
  baseImmediate: string;
  enhancedImmediate: string;
  baseQueued: string;
  baseBroadcast: string;
  enhancedQueued: string;
  enhancedBroadcast: string;
  baseMechanics: string;
  enhancedMechanics: string;
}

export interface CatalogCard {
  index: number;
  name: string;
  category: string;
  rarity: Rarity | string;
  value: number | "X";
  requiresPause: boolean;
  rollTypes: RollTypes;
  imageStem: string;
  automation?: CardAutomation;
}

export type QueuedStyle = "base" | "enhanced" | "negated" | "benefit" | "duplicateEffect";

export interface QueuedEffect {
  id: string;
  isProjectEffect: boolean;
  styles: QueuedStyle[];
  listDisplay: string;
  broadcastMsg?: string;
  helper: string;
  effectData?: Record<string, unknown>;
}

export interface PromptOption {
  id: string;
  label: string;
}

export interface DeckPrompt {
  cardId: string;
  text: string;
  options: PromptOption[];
  selectCount: number;
  input: "text" | "select" | "choice";
  /** fill writes the answer into the queue line. watch / board continue an instant card. */
  purpose: "fill" | "watch" | "board";
  tokens: string[];
  error?: string;
}

export interface WatchStep {
  kind: "watch";
  sourceId: string;
  defer: boolean;
  need: number;
  seen: string[];
  mode: "discardOrKeep" | "discard" | "enhance" | "zero";
  discardCount: number;
  enhanceKept: boolean;
  revalueKept: number | null;
  endIfTen: boolean;
  alsoRandomEnhance: boolean;
}

export interface BoardStep {
  kind: "board";
  sourceId: string;
  phase: "negate" | "zero" | "again";
  endIfTen: boolean;
  enhanceChosen: boolean;
  extraRandom: boolean;
  chosenId: string | null;
}

export type InstantSequence = WatchStep | BoardStep;

export interface ProjectSnap {
  id: string;
  title: string;
  die: number;
  dieMod: number;
  incrementNum: number;
  incrementUnit: string;
}

export interface PlayState {
  queue: QueuedEffect[];
  locks: { endGame: boolean; flip: boolean };
  /** Null when card effects resolve immediately. */
  deferRemaining: number | null;
  sequence: InstantSequence | null;
  marginCap: number | null;
  flipWatch: { cardId: string; amount: number; cap: number | null } | null;
  /** Rare copies already added by each Impending Doom card id. */
  doomCopies: Record<string, number>;
  prompt: DeckPrompt | null;
  storytellerPrompts: { cardId: string; text: string; source: string }[];
  spotlight: string[];
  suspendCategories: boolean;
}

export interface CatalogFile {
  version: number;
  generatedAt: string;
  cards: CatalogCard[];
}

export interface TargetRoll {
  color: string;
  rollId: string;
  rollType: RollType;
  playerLabel: string;
  margin: number;
}

export interface CardInstance {
  /** Internal catalog copy id (`${index}-${copy}`); never send to clients. */
  id: string;
  /** Opaque client-facing id — stable for the instance, reveals nothing about the face. */
  publicId: string;
  index: number;
  name: string;
  category: string;
  rarity: string;
  /** Printed / overridden numeric contribution; X counts as 0 unless overridden. */
  value: number;
  printedValue: number | "X";
  rollTypes: RollTypes;
  imageStem: string;
  zone: Zone;
  up: boolean;
  enhanced: boolean;
  negated: boolean;
  /** True when value was changed from the printed face. */
  revalued: boolean;
}

export interface GameState {
  version: 1;
  id: string;
  target: TargetRoll;
  cards: Record<string, CardInstance>;
  /** Slot 1..10 → card id */
  slots: Record<number, string | undefined>;
  adjust: number;
  autoDiscard: boolean;
  mode: GameMode;
  /** Face-up cards the Storyteller has multi-selected (yellow outline). */
  selectedIds: string[];
  /** Brief Pick Random winner flash; cleared on next unrelated mutation if desired. */
  highlightId: string | null;
  last: string | null;
  exhausted: boolean;
  /** Next flip should be enhanced (conservation of enhancement). */
  enhanceNext: boolean;
  ended: boolean;
  finalTotal: number | null;
  play: PlayState;
  /** Projects this deck may change when it ends. Not written to Tabletop Simulator. */
  projects: ProjectSnap[];
  /** Character lists the phone can ask about. Missing on games started before this field existed. */
  sheet?: DeckSheet;
  catalog?: CatalogCard[];
  createdAt: number;
  updatedAt: number;
}

export interface PublicTotals {
  complicationsTotal: number;
  adjustedMargin: number;
  buzzkillCapped: boolean;
  originalMargin: number;
}

export type ClientRole = "storyteller" | "player" | "observer";
