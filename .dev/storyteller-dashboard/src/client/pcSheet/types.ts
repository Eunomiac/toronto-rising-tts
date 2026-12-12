import type { ActiveCompulsion } from "../../shared/compulsionText";
import type { SeatColor } from "../catalogVocab";

export type { SeatColor };

export type Rating = {
  readonly base: number;
  readonly temp: number;
  readonly disabled: number;
};

export type Tracker = Rating & {
  readonly superficial: number;
  readonly aggravated: number;
  readonly stains: number;
};

export type Specialty = {
  readonly skill: string;
  readonly type: "standard" | "archaic" | string;
  readonly name: string;
  readonly decade?: number;
};

export type SeatSnapshot = {
  readonly portraitOptions?: readonly { value: string; label: string }[];
  readonly color: SeatColor;
  readonly playerId?: string;
  readonly charKey: string;
  readonly charName: string;
  readonly playerName: string;
  readonly clan: string;
  readonly bloodline: string;
  readonly titles: readonly string[];
  readonly generation: string;
  readonly birthPlace: string;
  readonly birthYear: number;
  readonly embracePlace: string;
  readonly embraceYear: number;
  readonly convictions: readonly string[];
  readonly desire: string;
  readonly ambition: string;
  /** Unoccupied seat (PC disconnected at a checkpoint). Read-only: connection is the sole authority. */
  readonly absentFromSession: boolean;
  /** Steam connection, or the simulated value in Assume Connected debug mode. */
  readonly connected: boolean;
  readonly deferAutoSeat: boolean;
  readonly deferConnect: boolean;
  /** Last hunt result the Storyteller confirmed on the Scenes tab (`flavor` absent for no resonance). */
  readonly huntResonance?: { readonly flavor?: string; readonly intensity: string; readonly margin: number; readonly at?: unknown };
  /** What the CSHEET display panel is showing this player (or last cleared state). */
  readonly displayPanel?: DisplayPanelState;
  /** Saved Storyteller broadcasts for this PC, oldest first. */
  readonly displayBroadcasts?: readonly DisplayBroadcast[];
  /** The resonance on page 1, if this player has one. */
  readonly personalResonance?: PersonalResonance;
  /** Sheet conditions other than resonance, oldest first as stored. */
  readonly personalCards?: readonly PersonalCard[];
  /** The selected Compulsion card in front of the seat (absent when none); `Clan` names the clan's Compulsion. */
  readonly compulsion?: ActiveCompulsion;
  readonly attributes: Record<string, Rating>;
  readonly skills: Record<string, Rating>;
  readonly specialties: readonly Specialty[];
  readonly health: Tracker;
  readonly willpower: Tracker;
  readonly humanity: Tracker;
  readonly bloodPotency: Rating;
  /** Raw `gameState.playerData.<pid>` for the JSON modal (dump + merge target). */
  readonly playerData: Record<string, unknown>;
  /** Latest current-session Experience Log entry (the Undo target). */
  readonly lastXpEntry?: XpEntryRef;
  readonly hunger: number;
  readonly hungerMax: number;
  readonly resolvedStatChanges: Record<string, number>;
  /** StatMod penalties: how many dots of this trait are disabled. Bonuses stay in `resolvedStatChanges`. */
  readonly statDisabled?: Record<string, number>;
  /** StatMod rows for advantages. A positive modifier is temporary dots; a negative one disables that many. */
  readonly advantageChanges?: readonly { readonly trait: string; readonly focus: string; readonly modifier: number | string }[];
  readonly badges: Record<string, number>;
  readonly bloodSurge: number;
  readonly mending: number;
  readonly discBonus: number;
  readonly discReroll: number;
  readonly baneSeverity: number;
  readonly healthMax: number;
  readonly willpowerMax: number;
  readonly humanityMax: number;
  readonly torpor: boolean;
  readonly hudFrenzy: boolean;
  readonly hudBlindfold: boolean;
  /** True when the HungerSensitivity mechanic is active for this PC. */
  readonly hungerSensitivity?: boolean;
  /** Advantage dots held by holding-phase projects, keyed `${name}|${focus}`. */
  readonly projectStakes: Record<string, number>;
  /** Page 4 entries from `gameState.relationships` linked to this PC, sorted by key. */
  readonly relationships: readonly RelationshipRow[];
};

/** Live CSHEET display panel text shown to one PC. */
export type DisplayPanelState = {
  readonly visible: boolean;
  readonly title?: string;
  readonly body?: string;
};

/** One saved broadcast row for the seat composer dropdown. */
export type DisplayBroadcast = {
  readonly id: string;
  readonly title?: string;
  readonly body?: string;
};

/** `gameState.relationships[key]`; `pcLinks` maps PC charKey -> link type (touchstone, sire, childe, thrall, …). */
export type RelationshipDraft = {
  pcLinks: Record<string, string>;
  npcKey?: string;
  headerLeft: string;
  headerRight: string;
  subheaderLeft: string;
  subheaderRight: string;
  body: string[];
  bondStrength?: number;
};

export type RelationshipRow = { readonly key: string; readonly entry: RelationshipDraft & { portrait: string } };

export type XpEntryRef = { readonly kind: "gain" | "spend"; readonly amount: number; readonly description: string };

export type PersonalResonance = {
  readonly temperament: string;
  readonly resonanceType: string;
  readonly dyscrasiaTitle?: string;
  readonly dyscrasiaDescription?: string;
  /** The card is still stored. No Resonance is keeping it off the sheet. */
  readonly suppressed?: boolean;
};

export type PersonalCard = {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly displayType: string;
  readonly textColor?: string;
  readonly displayOnSheet: boolean;
  readonly removalTrigger: string;
  readonly triggerLabel: string;
  readonly duration?: string;
  readonly mechanic?: string;
};

export type ManualCondition = { readonly id: string; readonly displayName: string };

export type SheetSnapshot = {
  readonly coterieData?: Record<string, unknown>;
  readonly courtPortraits?: readonly { value: string; label: string }[];
  readonly ok: boolean;
  readonly error?: string;
  /** TTS refused because the save has not finished loading (S.isReady false); retry shortly. */
  readonly loading?: boolean;
  readonly seats: readonly SeatSnapshot[];
  /** `gameState.sessionNum`: new XP entries land in this session's block. */
  readonly sessionNum?: number;
  /** Mechanics the other-condition form is allowed to turn on. */
  readonly manualConditions?: readonly ManualCondition[];
  /** Top-level chronicle tenets content (U7a); distinct from HUD panel toggles. */
  readonly chronicleTenets?: Readonly<Record<string, { readonly title: string; readonly description: string }>>;
};

export type DamageMode =
  | "addSuper"
  | "addAgg"
  | "removeSuper"
  | "removeAgg"
  | "clearSuper"
  | "clearAgg"
  | "mend"
  | "refresh";

export type PowerDraft = { name: string; level: number; notes: string };

export type AdvantageType = "backgrounds" | "merits" | "flaws";

export type AdvantageDraft = {
  portrait?: string;
  name: string;
  focus: string;
  base: number;
  max: number;
  temp: number;
  disabled: number;
  description: string[];
  rules: string[];
  source?: { book: string; page: number };
  sheetDisplay: boolean;
};

export type ApplyCommand =
  | { op: "courtAdvantageUpsert"; color: SeatColor; scope: "coterie" | "domain" | "haven"; type: AdvantageType; index?: number; fromType?: AdvantageType; expectName?: string; entry: AdvantageDraft }
  | { op: "courtAdvantageDelete"; color: SeatColor; scope: "coterie" | "domain" | "haven"; type: AdvantageType; index: number; expectName: string }
  | { op: "dotDelta"; color: SeatColor; family: "attributes" | "skills" | "bloodPotency" | "disciplines"; key: string; field: "base" | "temp" | "disabled"; delta: number }
  | { op: "disciplineAdd"; color: SeatColor; key: string }
  | { op: "disciplineRemove"; color: SeatColor; key: string }
  | { op: "disciplinePowerUpsert"; color: SeatColor; key: string; index?: number; power: PowerDraft }
  | { op: "disciplinePowerRemove"; color: SeatColor; key: string; index: number }
  | { op: "ritualUpsert"; color: SeatColor; kind: "rituals" | "ceremonies"; index?: number; entry: PowerDraft }
  | { op: "ritualRemove"; color: SeatColor; kind: "rituals" | "ceremonies"; index: number }
  | { op: "advantageUpsert"; color: SeatColor; type: AdvantageType; index?: number; fromType?: AdvantageType; expectName?: string; entry: AdvantageDraft }
  | { op: "advantageDelete"; color: SeatColor; type: AdvantageType; index: number; expectName: string }
  | { op: "advantageDotDelta"; color: SeatColor; type: AdvantageType; index: number; expectName: string; field: "base" | "temp" | "disabled"; delta: number }
  | { op: "badgeDelta"; color: SeatColor; key: string; delta: number }
  | { op: "damage"; color: SeatColor; which: "health" | "willpower"; mode: DamageMode }
  | { op: "humanity"; color: SeatColor; kind: "stain" | "base" | "remorse"; delta?: number; remorse?: "pass" | "fail" }
  | { op: "xpAppend"; color: SeatColor; amount: number; description: string }
  /** `includeDisconnected` awards every PC seat, including `absentFromSession` / not-connected. */
  | { op: "xpAppendAll"; color: SeatColor; amount: number; description: string; includeDisconnected?: boolean }
  | { op: "xpUndo"; color: SeatColor; expect?: XpEntryRef }
  | { op: "xpUndoAll"; color: SeatColor; expect: XpEntryRef; colors: readonly SeatColor[] }
  | { op: "relationshipUpsert"; color: SeatColor; key?: string; expectHeader?: string; entry: RelationshipDraft }
  | { op: "relationshipDelete"; color: SeatColor; key: string; expectHeader: string }
  | { op: "hunger"; color: SeatColor; delta: number }
  | { op: "personalResonance"; color: SeatColor; temperament: string; resonanceType: string }
  | { op: "personalDyscrasia"; color: SeatColor; title: string; description: string }
  | { op: "personalCardAdd"; color: SeatColor; mechanic?: string; displayOnSheet: boolean; displayType: string; textColor: string; kind: string; session?: number; year?: number; month?: number; day?: number; title: string; subtitle: string; description: string; duration: string }
  | { op: "personalCardRemove"; color: SeatColor; id: string }
  | { op: "personalDueConfirm"; color: SeatColor; id: string }
  | { op: "personalDueSkip"; color: SeatColor; id: string }
  | { op: "personalDueEdit"; color: SeatColor; id: string; kind: string; session?: number; year?: number; month?: number; day?: number; duration: string }
  | { op: "desire"; color: SeatColor; text: string }
  | { op: "displayPanelBroadcast"; color: SeatColor; title?: string; body?: string }
  | { op: "displayPanelHide"; color: SeatColor }
  | { op: "displayPanelSave"; color: SeatColor; title?: string; body?: string }
  | { op: "displayPanelDelete"; color: SeatColor; id: string }
  | { op: "torporClear"; color: SeatColor }
  | { op: "toggleFrenzy"; color: SeatColor }
  | { op: "toggleBlindfold"; color: SeatColor }
  | { op: "deferAutoSeat"; color: SeatColor; value: boolean }
  | { op: "deferConnect"; color: SeatColor; value: boolean }
  | { op: "autoSeat"; color: SeatColor }
  | { op: "connect"; color: SeatColor }
  | { op: "initiateRoll"; color: SeatColor; rollType: string }
  | { op: "mergePlayerData"; color: SeatColor; patch: Record<string, unknown>; deleteKeys?: readonly string[] }
  /** U7a: replace top-level chronicle tenets map (no seat required at apply time). */
  | { op: "chronicleTenetsSet"; chronicleTenets: Readonly<Record<string, { title: string; description: string }>> }
  /** U7a: replace coterie domain-control claims. */
  | { op: "coterieDomainControlSet"; domainControl: readonly { district: string; tier: "minor" | "major" | "full"; isSuspended: boolean }[] }
  /** U7a: replace personal domain-control claims for a seat. */
  | { op: "domainControlSet"; color: SeatColor; domainControl: readonly { district: string; tier: "minor" | "major" | "full"; isSuspended: boolean }[] };

export type RingTarget =
  | { kind: "trait"; family: "attributes" | "skills"; key: string }
  | { kind: "bloodPotency" }
  | { kind: "discipline"; key: string }
  | { kind: "advantage"; type: AdvantageType; index: number; name: string }
  | { kind: "damage"; which: "health" | "willpower" }
  | { kind: "humanity" };

/** One button of a trait ring: `left` / `right` are the commands a left / right click sends (PC sheet commands by default). */
export type RingAction<C = ApplyCommand> = {
  readonly id: string;
  readonly label: string;
  readonly image?: string;
  readonly badgeText?: string;
  readonly left: C;
  readonly right?: C;
  readonly closeOnPick?: boolean;
};

export type Identity = {
  readonly charKey: string;
  readonly fullName: string;
  readonly clan: string;
  readonly bloodline: string;
  readonly titles: readonly string[];
  readonly generation: string;
  readonly birthPlace: string;
  readonly birthYear: number;
  readonly embracePlace: string;
  readonly embraceYear: number;
  readonly ambition: string;
  readonly convictions: readonly string[];
};
