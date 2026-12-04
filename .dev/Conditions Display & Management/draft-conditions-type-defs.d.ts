/**
 * Draft types for Conditions.
 *
 * A ConditionMechanic is a registry entry in lib/condition_defs.ttslua.
 * An active mechanic on a character is only `true` or a small instance payload.
 * A Condition card is separate from both. It is defined first (DefinedCondition),
 * then applied onto a PC (AppliedCondition). AppliedCondition lives only in
 * `playerData[playerId].personalConditions`.
 *
 * A Location Mechanic is a mechanic id listed on a place. A Roll Mechanic is a
 * registry entry that changes rolls. Neither is a Condition. One mechanic id
 * can be listed on a location and also be a Roll Mechanic. A Condition can name
 * one mechanic or several. A location listing is never written onto the sheet.
 *
 * The card field that names a mechanic is `mechanic`. The Complications catalog
 * still stores its card template under the key `condition`. That template is
 * input to createCondition. It is not a mechanic id.
 */

/**
 * A whole number written into a mechanic id.
 * `2` and `+2` add temporary dots. `-2` disables that many dots.
 * `half` disables half the trait, counting temporary dots, rounded up.
 * `zero` disables the whole trait, counting temporary dots. `0` changes nothing.
 */
type StatModifier = `+${number}` | `-${number}` | `${number}` | "0" | "half" | "zero";

/**
 * `StatMod:<trait>:<modifier>` when the trait is taken once.
 * `StatMod:<trait>:<trait focus>:<modifier>` when the same trait can be taken
 * again with a different focus. Status is that kind of trait:
 * `StatMod:Status:Camarilla:+1`, `StatMod:Status:Clan Malkavian:+1`.
 * The last piece is always the modifier. Trait and focus do not contain colons.
 * While this mechanic is on, that trait's rating moves by the modifier.
 */
type StatModMechanicId =
  | `StatMod:${string}:${StatModifier}`
  | `StatMod:${string}:${string}:${StatModifier}`;

/**
 * `WPRerollLink:<pc_key>`.
 * When the character who has this mechanic spends Willpower to reroll,
 * the character named by `<pc_key>` also takes one point of superficial Willpower damage.
 */
type WPRerollLinkMechanicId = `WPRerollLink:${string}`;

/**
 * A mechanic id whose meaning depends on the pieces after the family name.
 * While the id is on in `playerData.mechanics`, `lib/mechanic_params.ttslua` applies it.
 */
/** `RollMod:<rollType>:<modifier>` adds that many dice to rolls of that type. */
type RollModMechanicId = `RollMod:${string}:${StatModifier}`;

/** `WPRerollLimit:<limit>` caps a Willpower reroll at that many dice. */
type WPRerollLimitMechanicId = `WPRerollLimit:${number}`;

/**
 * `WPRefresh:low` refreshes the lower of Resolve or Composure.
 * `WPRefresh:<number>` refreshes that many Willpower at session start.
 */
type WPRefreshMechanicId = `WPRefresh:${number}` | "WPRefresh:low";

type ParameterizedMechanicId =
  | StatModMechanicId
  | RollModMechanicId
  | WPRerollLimitMechanicId
  | WPRefreshMechanicId
  | WPRerollLinkMechanicId;

/** Ids with a row in lib/condition_defs.ttslua. */
type RegistryMechanicId =
  | "criminalLaunchBonus2" // Launch roll adds 2 dice to a criminal Background
  | "memoriamBonus2" // Memoriam roll gains 2 dice
  | "messyRouseTallyBonus" // one extra die per Messy Critical or Rouse check this scene
  | "messyCompulsion" // a confirmed Messy Critical draws a Compulsion
  | "fullWPReroll" // Willpower rerolls every die, including Hunger dice and 10s
  | "surviveFailure" // the first ordinary Failure queues a Drowning check
  | "doubleBloodSurge" // Blood Surge dice are doubled
  | "noFrenzy" // a failed frenzy check asks for a corrupt Ambition instead
  | "noBloodSurge" // Blood Surge cannot be activated
  | "upgradeStandardSuccess" // the first successful standard die showing 6–9 becomes a 10
  | "rerollSuccessfulRouse" // a successful Rouse check is rerolled once
  | "setHungerWPReroll" // Willpower sets one Hunger die to 10 instead of opening a reroll
  | "scaryWPReroll" // spending Willpower on a Messy, Bestial, or Total result provokes fear
  | "toxicRouse" // a failed Rouse check deals 1 aggravated Health damage
  | "scaryStain" // gaining Stains provokes fury
  | "noObvRouseDice" // an Oblivion Rouse check adds no Stains
  | "bestialReset" // Bestial Failure clears superficial Willpower damage
  | "woundToCompulsion" // entering a site with a wounded Willpower track draws a Compulsion
  | "torpor" // the Health track is filled with aggravated damage
  | "impairedHealth" // the Health track is full enough to impair
  | "impairedWillpower" // the Willpower track is full enough to impair
  | "impairedHumanity" // Stains have reached the Humanity track
  | "stained" // the character has at least one Stain
  | "hudFrenzy" // the frenzy overlay is showing
  | "hudBlindfold" // the blindfold overlay is showing
  | "bonusWPReroll" // one extra Willpower reroll
  | "noTakeHalf" // Take Half is not allowed
  | "noWPReroll" // Willpower cannot reroll dice
  | "noHungerDice" // the roll uses no Hunger dice
  | "noCriticals" // tens do not form criticals
  | "canRerollHunger" // Willpower may reroll Hunger dice
  | "BestialNullBasicSuccess" // each Bestial die cancels one success
  | "BestialNullCrit" // Bestial dice cancel normal tens
  | "NoMessyReroll" // a Messy Critical cannot be rerolled
  | "ExpensiveMessyReroll" // rerolling a Messy Critical costs 2 Willpower
  | "NoDisciplineBonus" // the Discipline bonus is not added
  | "bestialNull"; // Bestial dice cancel successes

/**
 * Resonance cards stay on the sheet and have no effect while this mechanic is on.
 * Clearing it lets those resonance cards apply again.
 */
type NoResonanceMechanicId = "NoResonance";

/** A registry id, `NoResonance`, or a parameterized id such as `StatMod:Status:Camarilla:+1`. */
type MechanicId = RegistryMechanicId | NoResonanceMechanicId | ParameterizedMechanicId;

/**
 * One registry entry. This object is never stored on a character.
 * `derive` is Lua. A mechanic with `canApplyManually: false` must have it.
 */
type MechanicKind =
  | "roll" // changes dice and roll results
  | "stat" // changes trackers or dot ratings
  | "ui"; // overlay or blindfold only

type ConditionMechanic = {
  id: RegistryMechanicId; // same string as the CD.Defs key; parameterized ids are not registry rows
  type: MechanicKind;
  displayName: string; // name shown to the Storyteller
  canApplyManually: boolean; // false means only derive may turn it on
  priority?: number; // higher wins when several mechanics touch the same thing
  derive?: (stats: unknown, activeMechanics: ActiveMechanics, statChanges?: Record<string, number>) => boolean; // Lua: should this mechanic be on
  deriveSticky?: boolean; // once on, derive will not turn it off (torpor)
  suppressedBy?: MechanicId[]; // these mechanics being on keep this one off
  instanceSchema?: { variant: "number" }; // extra payload required while on; blindfold uses variant
  statChanges?: Record<string, number>; // read-time dot and tracker adjustments, not saved into stats
  hud?: {
    overlay?: string; // overlay image id for this seat
    blindfoldVariant?: boolean; // overlay art comes from the blindfold variant
  };
  lighting?: { seatLight2?: string }; // seat spotlight mode while this mechanic is on
  /** Present when this is a Roll Mechanic. The same id may also be location-hosted or named by a Condition. */
  roll?: Record<string, unknown>; // patch merged into the roll policy
  showInRollOptions?: boolean; // listed in the Roll Options modal
  requiresMechanic?: MechanicId; // this mechanic applies only while that other mechanic is on
  onlyRollType?: string; // limits the effect to one roll kind, such as "launch"
};

declare namespace CD {
  type Defs = Record<RegistryMechanicId, ConditionMechanic>;
}

/**
 * `playerData[playerId].mechanics`.
 * Absent means the mechanic is off.
 */
type ActiveMechanicValue =
  | true // on, with no extra payload
  | { variant: number }; // blindfold art, from 1 through the variant count

type ActiveMechanics = Partial<Record<RegistryMechanicId | NoResonanceMechanicId, ActiveMechanicValue>> &
  Partial<Record<ParameterizedMechanicId, ActiveMechanicValue>>;

/** A registry entry that changes rolls. `memoriamBonus2` is one. `RollMod:launch:2` is a parameterized id, not this. */
type RollMechanic = ConditionMechanic & { roll: Record<string, unknown> };

/**
 * A mechanic id listed on a district, a site, or `sessionScene.mechanics`.
 * Present characters receive it in ActiveMechanics and lose it when they leave.
 * This is never an AppliedCondition.
 * The same id may also be a RollMechanic (`RollMod:launch:2`).
 */
type LocationMechanic = MechanicId;

/** `mechanics` on a district, site, or the active scene. */
type LocationMechanicList = LocationMechanic[];

/**
 * Roll Mechanics forced on or off for a single roll. The saved field is
 * `active.rollMechanicOverlay`. This does not write personalConditions.
 * A lasting roll effect on a character is an AppliedCondition whose `mechanic` is a RollMechanic.
 */
type RollMechanicOverlay = {
  forceOn: Partial<Record<MechanicId, true>>; // treat these mechanics as on for this roll
  forceOff: Partial<Record<MechanicId, true>>; // treat these mechanics as off for this roll
};

type TextColor =
  | "white" // title and subtitle draw in white
  | "gold" // title and subtitle draw in gold
  | "red"; // title and subtitle draw in red

type SheetDisplayType =
  | "theBeast" // page 2 card on the Beast background
  | "debilitation" // page 2 card on the debilitation background
  | "general"; // page 2 card on the general background

type SessionOffset =
  | 0 // the session in which the Condition is applied
  | 1 // the following session
  | 2; // the session after that

type DurationRule =
  | { kind: "EndOfScene" } // ask to remove it when the character leaves the scene
  | { kind: "ChangeOfBlood" } // ask when Hunger drops, or when Hunger reaches 5
  | { kind: "Manual" } // no prompt; the Storyteller removes it by hand
  | { kind: "EndOfSession"; offset: SessionOffset } // ask at the end of that session
  | {
      kind: "Clock"; // ask at dusk on this in-game date
      year: number; // chronicle year
      month: number; // 1 through 12
      day: number; // 1 through 31
    };

type RemovalTrigger =
  | "EndOfScene" // resolved from a scene duration rule
  | "ChangeOfBlood" // resolved from a change-of-blood duration rule
  | "Manual" // resolved from a manual duration rule, or from skipping a session or date
  | `EndOfSession${number}` // resolved session number, such as EndOfSession4
  | `Clock:${string}`; // resolved date, Clock:YYYY-MM-DD, checked at Toronto dusk

type PendingKind =
  | "EndOfScene" // a scene ending has fired and is waiting for confirm or skip
  | "ChangeOfBlood" // a Hunger change has fired and is waiting
  | "EndOfSession" // the session ending has fired and is waiting
  | "Clock"; // dusk on the stored date has passed and is waiting

type ResonanceTemperament =
  | "fleetingly" // weakest resonance
  | "intensely" // middle resonance
  | "acutely"; // strongest resonance; the only one that can carry a dyscrasia

type ResonanceType =
  | "Choleric" // common resonance
  | "Melancholic" // common resonance
  | "Phlegmatic" // common resonance
  | "Sanguine" // common resonance
  | "Primal" // rare resonance
  | "Ischemic" // rare resonance
  | "Mercurial"; // rare resonance

/** One mechanic id, or a list of them. An empty list is not allowed. */
type ConditionMechanicRef = MechanicId | [MechanicId, ...MechanicId[]];

/** Fields supplied to createCondition. `ownsMechanic` defaults to true when `mechanic` is set. */
type ConditionConfig = {
  displayOnSheet: boolean; // page 2 shows the card when this is true
  displayType: SheetDisplayType;
  textColor: TextColor;
  title: string; // card heading, clipped to 80 characters
  subtitle: string; // second line, clipped to 80 characters; drawn for every page-2 type
  description: string; // body text, clipped to 400 characters
  mechanic?: ConditionMechanicRef; // one mechanic, or several; each is turned on with the card
  ownsMechanic?: boolean; // defaults to true when mechanic is set; removal then clears every mechanic named here
  durationRule: DurationRule; // how the card ends, before the chronicle session is known
};

/**
 * A ConditionConfig after createCondition has minted the id and filled ownsMechanic.
 * It can be applied to a PC, and has not been applied yet.
 * Applying it uses the same fields no matter which process defined it.
 * No appliedOn, removalTrigger, duration, or seq.
 */
type DefinedCondition = ConditionConfig & {
  id: string; // random id minted by createCondition, before any character is chosen
} & (
  | { mechanic: ConditionMechanicRef; ownsMechanic: boolean } // removal clears every mechanic named here
  | { mechanic?: undefined; ownsMechanic: false } // display only; removal clears no mechanic
);

/** Mints `id` and sets `ownsMechanic`. Does not apply the Condition to a PC. */
type createCondition = (config: ConditionConfig) => DefinedCondition;

type AppliedSheetCondition = Omit<DefinedCondition, "durationRule"> & {
  appliedOn: number; // present-day clock packed as (((year * 12 + month) * 31 + day) * 24 + hour) * 60 + minute
  seq: number; // orders two cards stamped in the same minute; not part of the id
  removalTrigger: RemovalTrigger; // what the sheet and the due prompts read
  duration: string; // duration line on the card; empty when the ending is Manual and left blank
  durationRule?: DurationRule; // kept until the ending is skipped or edited
  pending?: PendingKind; // set once the ending has fired and is waiting for confirm or skip
  sceneLatch?: number; // scene epoch that already asked for an End of Scene removal
  hungerLatch?: string; // "old->new" Hunger change that already asked
  sessionLatch?: number; // session number that already asked
  dateLatch?: string; // Clock:YYYY-MM-DD value that already asked
};

/**
 * Written directly onto the PC. It does not pass through createCondition.
 * Page 1 tag. Ending is fixed: Hunger drops, or Hunger reaches 5.
 */
type ResonanceCondition = {
  id: string; // minted when the resonance is set, not by createCondition
  seq: number; // same-minute order among personalConditions
  appliedOn: number; // present-day clock when the resonance was set
  displayType: "resonance"; // page 1 tag, not a page 2 card
  displayOnSheet: false; // page 2 never shows this card
  temperament: ResonanceTemperament;
  resonanceType: ResonanceType;
  removalTrigger: "ChangeOfBlood"; // fixed; Hunger drop, or Hunger reaching 5
  title: ""; // the page 1 tag is art, not these strings
  subtitle: "";
  description: "";
  duration: "";
  dyscrasiaTitle?: string; // set only on an acute resonance
  dyscrasiaDescription?: string; // set only on an acute resonance
  pending?: "ChangeOfBlood"; // Hunger change is waiting for confirm or skip
  hungerLatch?: string; // "old->new" Hunger change that already asked
};

/**
 * A Condition sitting in `playerData[playerId].personalConditions`.
 * Page 2 shows a card when `displayOnSheet` is true and `displayType` is not `"resonance"`.
 * Subtitle is stored and drawn for every page-2 display type.
 */
type AppliedCondition = AppliedSheetCondition | ResonanceCondition;

/**
 * Card template on a Complications catalog row (`lib/complications_catalog.ttslua`).
 * The key on that row stays `condition`. createCondition turns one face of this
 * template into a DefinedCondition, whose mechanic id lives on `mechanic`.
 */
type ComplicationConditionTemplate = {
  title: string; // becomes the DefinedCondition title
  subtitle: string; // becomes the DefinedCondition subtitle
  style: SheetDisplayType; // stored as displayType on the DefinedCondition
  color: TextColor; // stored as textColor; unknown values become white
  baseDescription: string; // body used when the card is not enhanced
  enhancedDescription: string; // body used when the card is enhanced
  baseDuration: DurationRule; // ending used when the card is not enhanced
  enhancedDuration: DurationRule; // ending used when the card is enhanced
};

type ComplicationCatalogRow = {
  name: string; // deck-card name, such as Cognitive Dissonance
  category: string; // deck category printed on the card
  rarity: string; // Common, Uncommon, or Rare
  value: number; // margin added when this card counts
  requiresPause: boolean; // the Storyteller must Automate before the effect is queued
  dashboardPrompt: boolean; // Automate opens the Conditions form instead of applying silently
  automationKey?: string; // in-table receipt that turns a mechanic on beside the sheet card
  condition?: ComplicationConditionTemplate; // card template; not a mechanic id
  rollTypes: {
    standard: boolean; // this card can be dealt on a standard roll
    discipline: boolean; // this card can be dealt on a Discipline roll
    willpowerRoll: boolean; // this card can be dealt on a Willpower roll
    launch: boolean; // this card can be dealt on a Launch roll
    goal: boolean; // this card can be dealt on a goal roll
  };
};
