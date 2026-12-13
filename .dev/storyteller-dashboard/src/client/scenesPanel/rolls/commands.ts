import { createContext } from "react";
import type { RouseCheck } from "../../../shared/npcRollPlan";
import type { Resonance } from "../chronicleSheets";
import type { HuntOutcome, Intensity } from "../huntOdds";

/**
 * Roll commands for `GlobalDashboardRollsApply` (`dashboard/rolls.ttslua`). They never wait in the Send queue:
 * dice are live play, so each click goes to TTS at once.
 */

export type PoolDieAction = "addDie" | "remDie" | "addHungerDie" | "remHungerDie" | "addStandardDie" | "remStandardDie";

/** The two bars and their landing points are captured together, before the winners expand. */
type HuntBar = {
  readonly draw: number;
  readonly segments: readonly { readonly label: string; readonly chance: number }[];
};

export type HuntConfirm = {
  readonly color: string;
  readonly flavor: string | null;
  readonly intensity: Intensity;
  readonly margin: number;
  readonly outcome: HuntOutcome;
  readonly location: string;
  readonly modifiers: readonly Resonance[];
  readonly flavorBar: HuntBar;
  readonly intensityBar: HuntBar;
};

export type RollChoice = "hunger" | "stain" | "fail" | "violence";

export type RollOptionsApply = {
  readonly permanent: Readonly<Record<string, boolean>>;
  readonly structural: Readonly<Record<string, boolean>>;
  readonly mechanics: Readonly<Record<string, boolean>>;
  readonly rerolls: number;
  readonly diceRerolled: number;
};

export type RollsCommand =
  | { readonly op: "complications"; readonly color: string; readonly rollId: string }
  | { readonly op: "initiate"; readonly color: string; readonly rollType: string }
  | { readonly op: "difficulty"; readonly color: string; readonly value: number }
  | { readonly op: "rollType"; readonly color: string; readonly rollType: string }
  | ({ readonly op: "options"; readonly color: string } & RollOptionsApply)
  | { readonly op: "poolDie"; readonly color: string; readonly action: PoolDieAction }
  | { readonly op: "override"; readonly color: string; readonly resultClass: string }
  | { readonly op: "confirm"; readonly color: string }
  | { readonly op: "cancel"; readonly color: string }
  | { readonly op: "broadcast"; readonly color: string; readonly secretSafe?: boolean }
  | { readonly op: "npcInitiate"; readonly label: string; readonly rollType: string; readonly characterKey?: string }
  | { readonly op: "npcPool"; readonly kind: "hunger" | "normal"; readonly delta: 1 | -1 }
  | { readonly op: "npcDifficulty"; readonly value: number }
  | { readonly op: "npcRoll"; readonly secret?: boolean }
  | { readonly op: "npcHalf"; readonly quiet?: boolean }
  | { readonly op: "npcSurge"; readonly on: boolean; readonly dice: number }
  | { readonly op: "npcWp" }
  | { readonly op: "npcReroll"; readonly indices: readonly number[] }
  | { readonly op: "npcRecalc" }
  | { readonly op: "npcConfirm"; readonly quiet?: boolean; readonly secretSafe?: boolean }
  | { readonly op: "npcCancel" }
  | { readonly op: "npcReveal"; readonly broadcast?: boolean }
  | {
      readonly op: "duplicateRoll";
      readonly rollType: string;
      readonly fromColor?: string;
      readonly toColor?: string;
      readonly toCharacterKey?: string;
      readonly secret?: boolean;
    }
  | {
      readonly op: "retargetRoll";
      readonly fromColor?: string;
      readonly toColor?: string;
      readonly characterKey?: string;
    }
  | {
      readonly op: "applyRollSetup";
      readonly fromColor?: string;
      readonly toColor?: string;
    }
  | {
      readonly op: "difficultyFromMargin";
      readonly fromColor?: string;
      readonly toColor?: string;
      readonly secretSafe?: boolean;
    }
  | { readonly op: "pinToDrawer"; readonly slot: number; readonly color?: string; readonly secret?: boolean }
  | {
      readonly op: "npcStatRoll";
      readonly difficultyRule?: string;
      readonly kind: "roll" | "rouseOnly";
      readonly rollType: string;
      readonly normal: number;
      readonly hunger: number;
      readonly rage: number;
      readonly usesHungerTracker: boolean;
      readonly rouse: readonly RouseCheck[];
      readonly hungerOnFail: boolean;
      readonly heading: string;
      readonly line: string;
      readonly marginBonus: number;
      readonly marginLabel: string;
    }
  | { readonly op: "npcAnnounce"; readonly label: string; readonly characterKey?: string; readonly heading: string; readonly line: string }
  | { readonly op: "npcMend"; readonly key: string; readonly label: string; readonly heal: number }
  | { readonly op: "slotCancel"; readonly slot: number }
  | { readonly op: "slotBroadcast"; readonly slot: number }
  | { readonly op: "choice"; readonly color: string; readonly choice: RollChoice }
  | ({ readonly op: "hunt" } & HuntConfirm)
  | { readonly op: "setPermanent"; readonly permanent: Readonly<Record<string, boolean>> }
  | { readonly op: "showLoggedRoll"; readonly color: string; readonly entry: Readonly<Record<string, unknown>> };

export type RollsSend = (command: RollsCommand) => void;

/** The Scenes tab provides the live roll transport; a scene draft's preview leaves it unset (it offers no rolls). */
export const RollsCommandContext = createContext<RollsSend | null>(null);
