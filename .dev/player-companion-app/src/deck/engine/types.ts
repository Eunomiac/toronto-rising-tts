import type { DeckSheet } from "./sheet";
import type { publicCard } from "./game";
import type { QueuedProjectChange } from "./queueRules";
import type { CharacterKey } from "../../../worker/sessions";

export type PublicCard = NonNullable<ReturnType<typeof publicCard>>;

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

export interface CatalogCard {
  index: number;
  name: string;
  category: string;
  rarity: Rarity | string;
  value: number | "X";
  requiresPause: boolean;
  rollTypes: RollTypes;
  imageStem: string;
  /** Sheet Condition Base / Enhanced Description, when this card applies a Condition. */
  condition?: {
    baseDescription: string;
    enhancedDescription: string;
  };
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
  postGame?: { notice?: string; project?: QueuedProjectChange };
  replayId?: string;
}

export interface PromptOption {
  id: string;
  label: string;
}

export interface DeckPrompt {
  id?: string;
  cardId: string;
  text: string;
  subtext?: string;
  options: PromptOption[];
  selectCount: number;
  input: "text" | "select" | "choice";
  /** fill writes the answer into the queue line. watch / board continue an instant card. */
  purpose: "fill" | "watch" | "board" | "helper";
  tokens: string[];
  error?: string;
  replayId?: string;
  /** When set, render one labeled row per entry with the same option set (e.g. In A Bind stake dots). */
  rowLabels?: readonly string[];
  /** Allow the same option id in more than one selected answer (stakeTwo duplicate PC). */
  allowDuplicateSelections?: boolean;
}

export interface WatchStep {
  kind: "watch";
  sourceId: string;
  defer: boolean;
  need: number;
  seen: string[];
  mode: "discardOrKeep" | "discard" | "enhance" | "zero" | "collect";
  discardCount: number;
  enhanceKept: boolean;
  revalueKept: number | null;
  alsoRandomEnhance: boolean;
  continuation?: boolean;
  requestId?: string;
  cards?: PublicCard[];
  replayId?: string;
}

export interface BoardStep {
  kind: "board";
  sourceId: string;
  phase: "negate" | "zero" | "again";
  enhanceChosen: boolean;
  extraRandom: boolean;
  chosenId: string | null;
  replayId?: string;
}

export type InstantSequence = WatchStep | BoardStep;

export interface ProjectSnap {
  id: string;
  title: string;
  die: number;
  dieMod: number;
  incrementNum: number;
  incrementUnit: string;
  owner?: string;
  /** PC character key, or NPC catalog/freeform key for NPC-owned projects. */
  ownerKey?: string;
  scope?: number | null;
  current?: boolean;
}

export interface PlayState {
  queue: QueuedEffect[];
  locks: { endGame: boolean; flip: boolean };
  sequence: InstantSequence | null;
  marginCap: number | null;
  /** Rare copies already added by each Impending Doom card id. */
  doomCopies: Record<string, number>;
  prompt: DeckPrompt | null;
  storytellerPrompts: { cardId: string; text: string; source: string }[];
  spotlight: string[];
  suspendCategories: boolean;
  deferredCards?: string[];
  pendingResolutions?: PendingResolution[];
  suspendedSequences?: { sequence: WatchStep; pending: PendingResolution[] }[];
  cardEffects?: Record<string, CardEffects>;
  effectOrder?: number;
  deferActive?: boolean;
  completedFlipRequest?: { id: string; cards: PublicCard[] };
  helperPrompt?: { id: string; answer?: string };
  zeroedCategories?: string[];
  firstFlipId?: string;
  lastDealtSpillSlot?: number;
  replays?: Record<string, CardReplay>;
}

export interface PendingResolution {
  cardId: string;
  enhancedWatch?: boolean;
  reconcileOnly?: boolean;
  queueOnly?: boolean;
  replayId?: string;
  replayTargetId?: string;
  revalueTargets?: string[];
  enhanceTarget?: string;
}

export interface CardReplay {
  sourceId: string;
  targetId: string;
  parentId?: string;
  active: boolean;
  effect: CardEffects;
}

export interface CardEffects {
  version: "base" | "enhanced" | null;
  answers?: Partial<Record<"base" | "enhanced", string[]>>;
  baseTargets?: string[];
  enhancedTargets?: string[];
  contributions?: EffectContribution[];
  rareCopies?: string[];
  completed?: boolean;
  began?: boolean;
  reversed?: EffectContribution[];
  legacyQueue?: QueuedEffect;
}

export interface EffectContribution {
  cardId: string;
  changes: Partial<Pick<CardInstance, "value" | "revalued" | "enhanced" | "negated">>;
  before: Partial<Pick<CardInstance, "value" | "revalued" | "enhanced" | "negated">>;
  version: "base" | "enhanced";
  order: number;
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
  hasFlipped?: boolean;
  enhanced: boolean;
  negated: boolean;
  /** True when value was changed from the printed face. */
  revalued: boolean;
  /** Category exclusions can return to the deck independently of manual discards. */
  categoryRemoved?: boolean;
}

export interface GameState {
  version: 1;
  id: string;
  target: TargetRoll;
  cards: Record<string, CardInstance>;
  /** Primary slots 1..10 and spill-over slots 11..14. */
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
  /** Explicitly queued enhancement of the next flip. */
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
