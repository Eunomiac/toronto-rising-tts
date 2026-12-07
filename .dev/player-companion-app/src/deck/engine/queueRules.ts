import type { QueuedEffect } from "./types";
import type { ProjectStakeMods } from "../../../worker/sessions";

export type QueueChoice =
  | "condition" | "randomProject" | "project" | "npc" | "status" | "pc" | "twoPcs"
  | "conviction" | "tenet" | "knownProject" | "power" | "discipline" | "domainBenefit" | "stakeTwo";

type ProjectChange = {
  op: "addDie" | "halveDie" | "stepUnit" | "multiplyIncrement" | "reduceScope" | "halveScope";
  amount?: number;
  followUp?: "rush";
};

export type ProjectEffect = (ProjectChange & { target: "current" | "chosen" }) |
  { op: "addStake"; target: "current"; amount: number; participant: "owner" | "chosen" };

export type QueuedProjectChange = (ProjectChange | { op: "addStake"; additions: ProjectStakeMods }) & { id: string };

type TableEffect =
  | { kind: "tracker"; tracker: "health" | "willpower" | "humanity" | "hunger"; amount: number | "all"; damageType?: "aggravated" | "superficial" }
  | { kind: "xp"; amount: number }
  | { kind: "condition"; durationOffset: number; description: string; mechanics?: string; domainControl?: "chosen" | "all" }
  | { kind: "clearConditions" | "clanCompulsion" };

export type QueueFace = {
  display: string;
  broadcast?: string;
  choice?: QueueChoice;
  notice?: string;
  project?: ProjectEffect;
  tts?: TableEffect;
};

// [CPL] Cards U–AG. Branches and actions are typed here. Only display
// substitutions are evaluated at runtime.
const faces: Readonly<Partial<Record<string, Record<"base" | "enhanced", QueueFace>>>> = {
  "A Matter of Pride": {
    base: {
      display: "Suffer Aggravated Willpower Damage",
      broadcast: "<PC> suffers one point of Aggravated Willpower damage.",
      tts: { kind: "tracker", tracker: "willpower", amount: 1, damageType: "aggravated" },
    },
    enhanced: {
      display: "Suffer Aggravated Willpower Damage",
      broadcast: "<PC> suffers two points of Aggravated Willpower damage.",
      tts: { kind: "tracker", tracker: "willpower", amount: 2, damageType: "aggravated" },
    },
  },
  "A Moment of Despair": {
    base: {
      display: "Suffer Willpower Damage",
      broadcast: "<PC> suffers one point of unhalved Superficial Willpower damage.",
      tts: { kind: "tracker", tracker: "willpower", amount: 1, damageType: "superficial" },
    },
    enhanced: {
      display: "Suffer Willpower Damage",
      broadcast: "<PC> suffers three points of unhalved Superficial Willpower damage.",
      tts: { kind: "tracker", tracker: "willpower", amount: 3, damageType: "superficial" },
    },
  },
  "A Moment of Insight": {
    base: {
      display: "Gain 4 XP",
      broadcast: "<PC> gains 4 XP.",
      tts: { kind: "xp", amount: 4 },
    },
    enhanced: {
      display: "Gain 2 XP",
      broadcast: "<PC> gains 2 XP.",
      tts: { kind: "xp", amount: 2 },
    },
  },
  "A Moment of Inspiration": {
    base: {
      display: "Heal Willpower",
      broadcast: "<PC> heals all Superficial Willpower damage.",
      tts: { kind: "tracker", tracker: "willpower", amount: "all", damageType: "superficial" },
    },
    enhanced: {
      display: "Heal Willpower",
      broadcast: "<PC> heals one point of Superficial Willpower damage.",
      tts: { kind: "tracker", tracker: "willpower", amount: -1, damageType: "superficial" },
    },
  },
  "Absolution": {
    base: {
      display: "Clear \"Beast\" & \"Debilitation\" Complications",
      broadcast: "<PC> clears all active Beast and Debilitation effects.",
      tts: { kind: "clearConditions" },
    },
    enhanced: {
      display: "Clear <CHOSEN_CONDITION.name>",
      broadcast: "<PC> clears the <CHOSEN_CONDITION.name> Condition.",
      choice: "condition",
      tts: { kind: "clearConditions" },
    },
  },
  "At Cross Purposes": {
    base: {
      display: "Delay <CHOSEN_PROJECT.title>",
      broadcast: "The Project Die of <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project increases by two.",
      choice: "randomProject",
      project: { op: "addDie", target: "chosen", amount: 2 },
    },
    enhanced: {
      display: "Delay <CHOSEN_PROJECT.title>",
      broadcast: "The Project Die of <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project increases by four.",
      choice: "randomProject",
      project: { op: "addDie", target: "chosen", amount: 4 },
    },
  },
  "Blood Rush": {
    base: {
      display: "Suffer your Clan Compulsion",
      broadcast: "<PC> draws their Clan Compulsion.",
      tts: { kind: "clanCompulsion" },
    },
    enhanced: {
      display: "Suffer a Storyteller-Chosen Compulsion",
      broadcast: "The Storyteller will choose the Compulsion <PC> suffers.",
      notice: "Choose the Compulsion <PC.fullName> suffers. The Storyteller Dashboard will need this choice to start it.",
    },
  },
  "Breakthrough": {
    base: {
      display: "Advance <CHOSEN_PROJECT.owner.fullName>'s \"<CHOSEN_PROJECT.title>\" Project",
      broadcast: "<PC> reduces the Increment of <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project by one step.",
      choice: "project",
      project: { op: "stepUnit", target: "chosen" },
    },
    enhanced: {
      display: "Halve the Project Die of <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project",
      broadcast: "<PC> halves the Project Die of <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project, rounded down.",
      choice: "project",
      project: { op: "halveDie", target: "chosen" },
    },
  },
  "Cathexis": {
    base: {
      display: "Confront <CHOSEN_NPC.fullName> Before the Project Resolves",
      broadcast: "<PC> must confront the chosen NPC before <PROJECT.title> resolves, or the Project fails.",
      choice: "npc",
      notice: "Record that <PC.fullName> must confront <CHOSEN_NPC.fullName> before '<PROJECT.title>' resolves or the Project fails.",
    },
    enhanced: {
      display: "Storyteller Chooses an NPC to Confront",
      broadcast: "The Storyteller will choose the NPC <PC> must confront before <PROJECT.title> resolves. The Project fails if they do not.",
      notice: "Choose an NPC for <PC.fullName> to confront before '<PROJECT.title>' resolves. The Project fails if the confrontation does not happen in time.",
    },
  },
  "Cognitive Dissonance": {
    base: {
      display: "Weaker Willpower Reroll",
      broadcast: "<PC> can reroll at most two dice when spending Willpower until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "The maximum number of dice you can reroll when spending Willpower is two until the end of the Session after next.", mechanics: "WPRerollLimit:2" },
    },
    enhanced: {
      display: "Reroll at Most One Die with Willpower",
      broadcast: "<PC> can reroll at most one die when spending Willpower until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "The maximum number of dice you can reroll when spending Willpower is one until the end of the Session after next.", mechanics: "WPRerollLimit:1" },
    },
  },
  "Collateral Damage": {
    base: {
      display: "Touchstone Endangered",
      broadcast: "One of <PC>'s Touchstones is endangered.",
      notice: "Choose which of <PC.fullName>'s Touchstones is endangered and record the danger.",
    },
    enhanced: {
      display: "Touchstone Endangered",
      broadcast: "One of <PC>'s Touchstones is endangered by <PC>'s own actions.",
      notice: "Choose which of <PC.fullName>'s Touchstones is endangered. <PC.fullName> is the source of the danger.",
    },
  },
  "Costly Blunder": {
    base: {
      display: "Suffer Aggravated Health Damage",
      broadcast: "<PC> suffers one point of Aggravated Health damage.",
      tts: { kind: "tracker", tracker: "health", amount: 1, damageType: "aggravated" },
    },
    enhanced: {
      display: "Suffer Aggravated Health Damage",
      broadcast: "<PC> suffers two points of Aggravated Health damage.",
      tts: { kind: "tracker", tracker: "health", amount: 2, damageType: "aggravated" },
    },
  },
  "Crisis Management": {
    base: {
      display: "Halve the Project Die and Rush <CHOSEN_PROJECT.owner.fullName>'s \"<CHOSEN_PROJECT.title>\" Project",
      broadcast: "<PC> halves the Project Die of <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project and prepares to Rush it.",
      choice: "project",
      notice: "Prepare a Rush attempt by <PC.fullName> against <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project.",
      project: { op: "halveDie", target: "chosen", followUp: "rush" },
    },
    enhanced: {
      display: "Rush <CHOSEN_PROJECT.owner.fullName>'s \"<CHOSEN_PROJECT.title>\" Project",
      broadcast: "<PC> prepares to Rush <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project.",
      choice: "project",
      notice: "Prepare a Rush attempt by <PC.fullName> against <CHOSEN_PROJECT.owner.fullName>'s '<CHOSEN_PROJECT.title>' Project.",
    },
  },
  "Ennui": {
    base: {
      display: "−1 Humanity",
      broadcast: "<PC>'s Humanity is reduced by one until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Your Humanity is reduced by one until the end of the Session after next.", mechanics: "StatMod:humanity:-1" },
    },
    enhanced: {
      display: "−2 Humanity",
      broadcast: "<PC>'s Humanity is reduced by two until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Your Humanity is reduced by two until the end of the Session after next.", mechanics: "StatMod:humanity:-2" },
    },
  },
  "Espionage": {
    base: {
      display: "Discover a Rival Project",
      broadcast: "<PC> will discover a random NPC Project.",
      notice: "Randomly choose an undiscovered NPC Project, then reveal it to <PC.fullName>.",
    },
    enhanced: {
      display: "Gain +2 to the Next NPC Project Discovery or Investigation Roll",
      broadcast: "<PC> gains a +2 bonus to their next roll to discover or investigate an NPC Project.",
      notice: "Record a one-use +2 bonus to <PC.fullName>'s next roll to discover or investigate an NPC Project. Consume it on the qualifying roll.",
    },
  },
  "Exhausted": {
    base: {
      display: "Weaker Willpower Refresh",
      broadcast: "<PC>'s Willpower refresh equals the lower of their Resolve or Composure until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Your Willpower refresh equals the lowest of your Resolve or Composure until the end of the Session after next.", mechanics: "WPRefresh:low" },
    },
    enhanced: {
      display: "Willpower Refresh 1",
      broadcast: "<PC>'s Willpower refresh is one until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Your Willpower refresh equals one until the end of the Session after next.", mechanics: "WPRefresh:1" },
    },
  },
  "Fake News": {
    base: {
      display: "Lose 2 XP",
      broadcast: "<PC> loses 2 XP.",
      tts: { kind: "xp", amount: -2 },
    },
    enhanced: {
      display: "Lose 4 XP",
      broadcast: "<PC> loses 4 XP.",
      tts: { kind: "xp", amount: -4 },
    },
  },
  "False Lead": {
    base: {
      display: "Delay This Project",
      broadcast: "The Increment of <PROJECT.title> is doubled.",
      project: { op: "multiplyIncrement", target: "current", amount: 2 },
    },
    enhanced: {
      display: "Delay This Project",
      broadcast: "The Increment of <PROJECT.title> is tripled.",
      project: { op: "multiplyIncrement", target: "current", amount: 3 },
    },
  },
  "Fan the Flames": {
    base: {
      display: "Advance Rival Projects",
      broadcast: "The Storyteller will advance three adversarial NPC Projects.",
      notice: "Reduce the Project Die of three adversarial NPC Projects by one. If fewer than three qualify, flag the shortfall for a Storyteller ruling.",
    },
    enhanced: {
      display: "Advance All Adversarial NPC Projects",
      broadcast: "The Storyteller will advance all adversarial NPC Projects.",
      notice: "Reduce the Project Die of every adversarial NPC Project by one.",
    },
  },
  "Favors": {
    base: {
      display: "Resolve a Minor Boon",
      broadcast: "<PC> will cash in a Minor Boon or owe one to a random NPC if they have none.",
      notice: "Help <PC.fullName> cash in a Minor Boon. If they have none, randomly choose an NPC they now owe a Minor Boon.",
    },
    enhanced: {
      display: "Resolve a Major Boon",
      broadcast: "<PC> will cash in a Major Boon or owe one to a random NPC if they have none.",
      notice: "Help <PC.fullName> cash in a Major Boon. If they have none, randomly choose an NPC they now owe a Major Boon.",
    },
  },
  "Field Work": {
    base: {
      display: "Gain one Hunger",
      broadcast: "<PC> gains one Hunger.",
      tts: { kind: "tracker", tracker: "hunger", amount: 1 },
    },
    enhanced: {
      display: "Gain Two Hunger",
      broadcast: "<PC> gains two Hunger.",
      tts: { kind: "tracker", tracker: "hunger", amount: 2 },
    },
  },
  "Friction": {
    base: {
      display: "Anger Other Kindred",
      broadcast: "<PC> attracts the ire of an Ancilla or a group of equivalent strength.",
      notice: "Choose the Ancilla-level NPC or group of equivalent strength whose ire <PC.fullName> attracts.",
    },
    enhanced: {
      display: "Anger Other Kindred",
      broadcast: "<PC> attracts the ire of an Elder or a group of equivalent strength.",
      notice: "Choose the Elder-level NPC or group of equivalent strength whose ire <PC.fullName> attracts.",
    },
  },
  "Guilt By Association": {
    base: {
      display: "−1 Status: <CHOSEN_ADVANTAGE.focus>",
      broadcast: "<PC>'s Status (<CHOSEN_ADVANTAGE.focus>) is reduced by one until the end of the Session after next.",
      choice: "status",
      tts: { kind: "condition", durationOffset: 2, description: "Choose your highest Status Advantage. Reduce it by one until the end of the Session after next.", mechanics: "StatMod:Status:<CHOSEN_ADVANTAGE.focus>:-1" },
    },
    enhanced: {
      display: "−2 Status: <CHOSEN_ADVANTAGE.focus>",
      broadcast: "<PC>'s Status (<CHOSEN_ADVANTAGE.focus>) is reduced by two until the end of the Session after next.",
      choice: "status",
      tts: { kind: "condition", durationOffset: 2, description: "Choose your highest Status Advantage. Reduce it by two until the end of the Session after next.", mechanics: "StatMod:Status:<CHOSEN_ADVANTAGE.focus>:-2" },
    },
  },
  "Heavy Lies the Crown": {
    base: {
      display: "WP Reroll Link: <CHOSEN_PC.fullName>",
      broadcast: "When <PC> spends Willpower to reroll, <CHOSEN_PC.fullName> must also spend Willpower until the end of the next Session.",
      choice: "pc",
      tts: { kind: "condition", durationOffset: 1, description: "Choose a coterie-mate. Until the end of the next Session, when you spend Willpower to reroll, they must also spend Willpower.", mechanics: "WPRerollLink:<CHOSEN_PC.key>" },
    },
    enhanced: {
      display: "WP Reroll Link: <CHOSEN_PCS[0].fullName> and <CHOSEN_PCS[1].fullName>",
      broadcast: "When <PC> spends Willpower to reroll, <CHOSEN_PCS[0].fullName> and <CHOSEN_PCS[1].fullName> must also spend Willpower until the end of the next Session.",
      choice: "twoPcs",
      tts: { kind: "condition", durationOffset: 1, description: "Choose two coterie-mates. until the end of the next Session, whenever you spend Willpower to reroll, they must also spend Willpower.", mechanics: "WPRerollLink:<CHOSEN_PCS[0].key>, WPRerollLink:<CHOSEN_PCS[1].key>" },
    },
  },
  "Immortal Clay": {
    base: {
      display: "Change a Conviction",
      broadcast: "<PC> will replace the Conviction '<CHOSEN_CONVICTION.name>'.",
      choice: "conviction",
      notice: "Work with <PC.fullName> to replace the Conviction '<CHOSEN_CONVICTION.name>'.",
    },
    enhanced: {
      display: "Change a Chronicle Tenet",
      broadcast: "<PC> and the Storyteller will replace the Chronicle Tenet '<CHOSEN_TENET.title>'.",
      choice: "tenet",
      notice: "Work with <PC.fullName> to design a Chronicle Tenet to replace '<CHOSEN_TENET.title>'.",
    },
  },
  "In A Bind": {
    base: {
      display: "<CHOSEN_PC.fullName> Must Stake an Advantage",
      broadcast: "<CHOSEN_PC.fullName> must stake one Advantage on <PROJECT.title>. If the requirement cannot be met, the Project fails.",
      choice: "pc",
      project: { op: "addStake", target: "current", amount: 1, participant: "chosen" },
      notice: "Record the selected coterie-mate’s one-Advantage stake requirement.",
    },
    enhanced: {
      display: "Other Coterie-Mates Must Stake Two Advantages",
      broadcast: "Other coterie-mates must stake a total of two Advantages on <PROJECT.title>. If they cannot, the Project fails.",
      choice: "stakeTwo",
      project: { op: "addStake", target: "current", amount: 2, participant: "chosen" },
      notice: "Record the two-Advantage stake requirement for other coterie-mates.",
    },
  },
  "In the Red": {
    base: {
      display: "Extra Stake",
      broadcast: "<PC> must stake one additional Advantage on <PROJECT.title>.",
      project: { op: "addStake", target: "current", amount: 1, participant: "owner" },
      notice: "Record one additional Advantage required from the player.",
    },
    enhanced: {
      display: "Stake Two Additional Advantages",
      broadcast: "<PC> must stake two additional Advantages on <PROJECT.title>.",
      project: { op: "addStake", target: "current", amount: 2, participant: "owner" },
      notice: "Record two additional Advantages required from the player.",
    },
  },
  "Irresistible Opportunity": {
    base: {
      display: "Hijack or Loot '<CHOSEN_PROJECT.title>'",
      broadcast: "<PC> will attempt to Hijack or Loot '<CHOSEN_PROJECT.title>' with a +4 bonus to those rolls.",
      choice: "knownProject",
      notice: "Prepare <PC.fullName>'s attempt to Hijack or Loot '<CHOSEN_PROJECT.title>'. Apply +4 to rolls for that attempt.",
    },
    enhanced: {
      display: "Hijack or Loot '<CHOSEN_PROJECT.title>'",
      broadcast: "<PC> will attempt to Hijack or Loot '<CHOSEN_PROJECT.title>'.",
      choice: "knownProject",
      notice: "Prepare <PC.fullName>'s attempt to Hijack or Loot '<CHOSEN_PROJECT.title>'.",
    },
  },
  "Loose Lips": {
    base: {
      display: "Word Gets Out",
      broadcast: "Word of <PROJECT.title> will reach someone who was unaware of it.",
      notice: "Randomly choose an NPC who is unaware of '<PROJECT.title>'. That NPC now knows the Project.",
    },
    enhanced: {
      display: "Project Becomes Common Knowledge",
      broadcast: "<PROJECT.title> becomes common knowledge among the Kindred of Toronto.",
      notice: "Record that '<PROJECT.title>' is common knowledge among the Kindred of Toronto.",
    },
  },
  "Mental Block": {
    base: {
      display: "Can't Use \"<CHOSEN_POWER.name>\"",
      broadcast: "<PC> cannot use <CHOSEN_POWER.name> until the end of the Session after next.",
      choice: "power",
      tts: { kind: "condition", durationOffset: 2, description: "Choose a Discipline Power. You may not use that Power until the end of the Session after next." },
    },
    enhanced: {
      display: "Can't Use \"<CHOSEN_DISCIPLINE.name>\"",
      broadcast: "<PC> cannot use <CHOSEN_DISCIPLINE.name> until the end of the Session after next.",
      choice: "discipline",
      tts: { kind: "condition", durationOffset: 2, description: "Choose a Discipline. You may not use that Discipline until the end of the Session after next." },
    },
  },
  "Micromanagement": {
    base: {
      display: "Reroll Rouse Checks",
      broadcast: "<PC> must reroll successful Rouse Checks until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "You must reroll successful Rouse Checks until the end of the next Session.", mechanics: "rerollSuccessfulRouse" },
    },
    enhanced: {
      display: "Reroll Rouse Checks",
      broadcast: "<PC> must reroll successful Rouse Checks until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "You must reroll winning Rouse Checks until the end of the Session after next.", mechanics: "rerollSuccessfulRouse" },
    },
  },
  "Necessary Evils": {
    base: {
      display: "Gain a Stain",
      broadcast: "<PC> gains one Stain.",
      tts: { kind: "tracker", tracker: "humanity", amount: 1 },
    },
    enhanced: {
      display: "Gain Two Stains",
      broadcast: "<PC> gains two Stains.",
      tts: { kind: "tracker", tracker: "humanity", amount: 2 },
    },
  },
  "Obsessed": {
    base: {
      display: "−2 to Social Rolls",
      broadcast: "<PC> suffers a −2 penalty to Social rolls until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Suffer a −2 penalty to Social rolls until the end of the next Session." },
    },
    enhanced: {
      display: "−2 to Social Rolls",
      broadcast: "<PC> suffers a −2 penalty to Social rolls until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Suffer a -2 penalty to Social rolls until the end of the Session after next." },
    },
  },
  "Overwhelmed": {
    base: {
      display: "−2 to Mental Rolls",
      broadcast: "<PC> suffers a −2 penalty to Mental rolls until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Suffer a −2 penalty to Mental rolls until the end of the next Session." },
    },
    enhanced: {
      display: "−2 to Mental Rolls",
      broadcast: "<PC> suffers a −2 penalty to Mental rolls until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Suffer a -2 penalty to Mental rolls until the end of the Session after next." },
    },
  },
  "Preoccupied": {
    base: {
      display: "−1 to Social Rolls",
      broadcast: "<PC> suffers a −1 penalty to Social rolls until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Suffer a −1 penalty to Social rolls until the end of the next Session." },
    },
    enhanced: {
      display: "−1 to Social Rolls",
      broadcast: "<PC> suffers a −1 penalty to Social rolls until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Suffer a -1 penalty to Social rolls until the end of the Session after next." },
    },
  },
  "Prolonged Absence": {
    base: {
      display: "Reduce <CHOSEN_BENEFIT.districtName>'s Domain Control Benefit",
      broadcast: "<PC>'s Domain Control benefit in <CHOSEN_BENEFIT.districtName> is <CHOSEN_BENEFIT.consequence> until the end of the Session after next.",
      choice: "domainBenefit",
      tts: { kind: "condition", durationOffset: 2, domainControl: "chosen", description: "Reduce the chosen Domain Control benefit by one tier. Suppress a Minor benefit." },
    },
    enhanced: {
      display: "Lose All Domain Control Benefits",
      broadcast: "All of <PC>'s Domain Control benefits are suppressed until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, domainControl: "all", description: "Suppress all Domain Control benefits." },
    },
  },
  "Pyrrhic Victory": {
    base: {
      display: "Reduce Project Rewards",
      broadcast: "The Scope of <PROJECT.title> is reduced by one. The Storyteller will revise its related rewards.",
      notice: "Review the rewards for <PROJECT.title> after reducing its Scope. If the Scope cannot go lower, rule on the reduction first.",
      project: { op: "reduceScope", target: "current" },
    },
    enhanced: {
      display: "Halve Project Scope and Reduce Rewards",
      broadcast: "The Scope of <PROJECT.title> is halved, rounded down. The Storyteller will revise its related rewards.",
      notice: "Review the rewards for <PROJECT.title> after halving its Scope. If the halved Scope is below the minimum, rule on the reduction first.",
      project: { op: "halveScope", target: "current" },
    },
  },
  "Silent Beneficiary": {
    base: {
      display: "Greatly Advance One Rival Project",
      broadcast: "The Storyteller will halve the Project Die of a random undiscovered NPC Project.",
      notice: "Randomly choose an undiscovered NPC Project and set its Project Die to half its current value, rounded down.",
    },
    enhanced: {
      display: "Set One Undiscovered Rival Project's Die to One",
      broadcast: "The Storyteller will reduce the Project Die of a random undiscovered NPC Project to one.",
      notice: "Randomly choose an undiscovered NPC Project and set its Project Die to one.",
    },
  },
  "Spread Thin": {
    base: {
      display: "−1 to Mental Rolls",
      broadcast: "<PC> suffers a −1 penalty to Mental rolls until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Suffer a −1 penalty to Mental rolls until the end of the next Session." },
    },
    enhanced: {
      display: "−1 to Mental Rolls",
      broadcast: "<PC> suffers a −1 penalty to Mental rolls until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Suffer a -1 penalty to Mental rolls until the end of the Session after next." },
    },
  },
  "Tangled Webs": {
    base: {
      display: "Rivals Ally Against You",
      broadcast: "Two NPCs will form a partnership opposed to <PROJECT.title>.",
      notice: "Choose two NPCs and a common goal they will pursue together that opposes '<PROJECT.title>'.",
    },
    enhanced: {
      display: "Rivals Ally Against Your Coterie",
      broadcast: "Two NPCs will form an indefinite alliance opposed to <PC>'s coterie.",
      notice: "Choose two NPCs who will form an indefinite alliance opposed to <PC.fullName>'s coterie.",
    },
  },
  "The Beast Ascendant": {
    base: {
      display: "Bestial Dice Negate Successes",
      broadcast: "Each Bestial Die <PC> rolls negates one success until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Bestial Dice negate successes until the end of the Session after next.", mechanics: "BestialNullBasicSuccess" },
    },
    enhanced: {
      display: "Bestial Dice Negate Successes and Critical Dice",
      broadcast: "Each Bestial Die <PC> rolls negates one success and one Critical non-Hunger Die until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Each Bestial Die negates one success and one Critical non-Hunger Die until the end of the Session after next.", mechanics: "BestialNullBasicSuccess, BestialNullCrit" },
    },
  },
  "The Beast Despotic": {
    base: {
      display: "Suffer the Prey Exclusion Flaw",
      broadcast: "<PC> cannot feed on one class of prey chosen by the Storyteller until the end of the Session after next.",
      notice: "Choose the class of prey <PC.fullName> cannot feed on until the end of the Session after next. Record it as Prey Exclusion.",
    },
    enhanced: {
      display: "Suffer the Prey Exclusion Flaw",
      broadcast: "<PC> can feed only on the class of prey chosen by the Storyteller until the end of the Session after next.",
      notice: "Choose the only class of prey <PC.fullName> can feed on until the end of the Session after next. Record it as Prey Exclusion.",
    },
  },
  "The Beast Insatiable": {
    base: {
      display: "Slake Less Hunger",
      broadcast: "<PC> slakes one less Hunger from humans, bagged blood, and animals until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "−1 Hunger slaked from humans, bagged blood and animals until the end of the next Session." },
    },
    enhanced: {
      display: "Slake Less Hunger",
      broadcast: "<PC> slakes one less Hunger from humans, bagged blood, and animals until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "-1 Hunger slaked from humans, bagged blood and animals until the end of the Session after next." },
    },
  },
  "The Beast Insensate": {
    base: {
      display: "Numb to Resonance",
      broadcast: "<PC> cannot benefit from Resonance or Dyscrasias of the Blood until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "You are unable to benefit from Resonance or Dyscrasias of the Blood until the end of the next Session.", mechanics: "NoResonance" },
    },
    enhanced: {
      display: "Numb to Resonance",
      broadcast: "<PC> cannot benefit from Resonance or Dyscrasias of the Blood until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "You are unable to benefit from Resonance or Dyscrasias of the Blood until the end of the Session after next.", mechanics: "NoResonance" },
    },
  },
  "The Beast Perilous": {
    base: {
      display: "Weaker Humane Feeding",
      broadcast: "<PC> must kill a human to reduce Hunger below 2 until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "You must kill a human to reduce your Hunger below 2 until the end of the Session after next." },
    },
    enhanced: {
      display: "Kill to Reduce Hunger Below 3",
      broadcast: "<PC> must kill a human to reduce Hunger below 3 until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "You must kill a human to reduce your Hunger below 3 until the end of the Session after next." },
    },
  },
  "The Beast Rampant": {
    base: {
      display: "Can't Reroll Next Messy Critical",
      broadcast: "<PC> may not spend Willpower to reroll their next Messy Critical.",
      tts: { kind: "condition", durationOffset: 1, description: "The next time you roll a Messy Critical, you may not spend Willpower to reroll it.", mechanics: "NoMessyReroll" },
    },
    enhanced: {
      display: "Can't Reroll Messy Criticals",
      broadcast: "<PC> may not spend Willpower to reroll Messy Criticals until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "You may not reroll Messy Criticals until the end of the next Session.", mechanics: "NoMessyReroll" },
    },
  },
  "The Beast Ravenous": {
    base: {
      display: "Sensitive to Hunger Frenzy",
      broadcast: "<PC>'s Hunger counts as one point higher when checking for hunger frenzy until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Your Hunger is treated as one point higher when checking for hunger frenzy until the end of the next Session." },
    },
    enhanced: {
      display: "Sensitive to Hunger Frenzy",
      broadcast: "<PC>'s Hunger counts as one point higher when checking for hunger frenzy until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Your Hunger is treated as one point higher when checking hunger frenzy until the end of the Session after next." },
    },
  },
  "The Beast Scorned": {
    base: {
      display: "Can't Blood Surge",
      broadcast: "<PC> cannot activate Blood Surge until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "You may not activate Blood Surge until the end of the Session after next.", mechanics: "noBloodSurge" },
    },
    enhanced: {
      display: "No Blood Surge or Discipline Bonus",
      broadcast: "<PC> cannot activate Blood Surge or receive their Discipline Bonus until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "You may not activate Blood Surge and you do not receive your Discipline Bonus until the end of the Session after next.", mechanics: "noBloodSurge, NoDisciplineBonus" },
    },
  },
  "Tilted": {
    base: {
      display: "−1 to Physical Rolls",
      broadcast: "<PC> suffers a −1 penalty to Physical rolls until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Suffer a −1 penalty to Physical rolls until the end of the next Session." },
    },
    enhanced: {
      display: "−1 to Physical Rolls",
      broadcast: "<PC> suffers a −1 penalty to Physical rolls until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Suffer a -1 penalty to Physical rolls until the end of the Session after next." },
    },
  },
  "Under the Bus": {
    base: {
      display: "<CHOSEN_PC.fullName> Must Draw a Complication",
      broadcast: "<CHOSEN_PC.fullName> will draw and resolve a zero-value Complication in Tabletop Simulator.",
      choice: "pc",
      notice: "Have <CHOSEN_PC.fullName> draw and resolve a zero-value Base Complication in Tabletop Simulator.",
    },
    enhanced: {
      display: "<CHOSEN_PC.fullName> Must Draw an Enhanced Complication",
      broadcast: "<CHOSEN_PC.fullName> will draw and resolve a zero-value Enhanced Complication in Tabletop Simulator.",
      choice: "pc",
      notice: "Have <CHOSEN_PC.fullName> draw and resolve a zero-value Enhanced Complication in Tabletop Simulator.",
    },
  },
  "Weight of the World": {
    base: {
      display: "−2 to Physical Rolls",
      broadcast: "<PC> suffers a −2 penalty to Physical rolls until the end of the next Session.",
      tts: { kind: "condition", durationOffset: 1, description: "Suffer a −2 penalty to Physical rolls until the end of the next Session." },
    },
    enhanced: {
      display: "−2 to Physical Rolls",
      broadcast: "<PC> suffers a −2 penalty to Physical rolls until the end of the Session after next.",
      tts: { kind: "condition", durationOffset: 2, description: "Suffer a -2 penalty to Physical rolls until the end of the Session after next." },
    },
  },
};

export function queueFace(name: string, version: "base" | "enhanced"): QueueFace | undefined {
  return Object.hasOwn(faces, name) ? faces[name]?.[version] : undefined;
}

export function tableEffect(
  face: QueueFace,
  name: string,
  version: "base" | "enhanced",
  render: (template: string) => string,
  answers?: string[],
  sessionNum?: number,
): Pick<QueuedEffect, "helper" | "effectData"> {
  const effect = face.tts;
  if (!effect) return { helper: "queueNote" };
  const title = version === "enhanced" ? `${name} (Enhanced)` : name;
  switch (effect.kind) {
    case "tracker":
      return { helper: "queueTracker", effectData: { tracker: effect.tracker, amount: effect.amount, damageType: effect.damageType,
        ...(effect.amount === "all" || effect.amount < 0 ? { actor: render("<PC>") } : {}) } };
    case "xp":
      return { helper: "queueXP", effectData: { amount: effect.amount, note: title } };
    case "condition":
      return { helper: "queueConditions", effectData: {
        title, durationOffset: effect.durationOffset, description: render(face.broadcast || effect.description),
        ...(sessionNum === undefined ? {} : { endsAtSession: sessionNum + effect.durationOffset }),
        mechanics: effect.mechanics ? render(effect.mechanics) : "",
        ...(effect.domainControl === "all" ? { domainControl: { all: true } } : {}),
        ...(effect.domainControl === "chosen" && answers?.[0] ? { domainControl: { district: answers[0] } } : {}),
        style: name.startsWith("The Beast") ? "theBeast" : "debilitation",
      } };
    case "clearConditions":
      return { helper: "clearConditions", effectData: { conditionId: answers?.[0], actor: render("<PC>") } };
    case "clanCompulsion":
      return { helper: "clanCompulsion", effectData: {} };
  }
}
