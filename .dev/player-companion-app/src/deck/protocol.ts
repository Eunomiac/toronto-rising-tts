import type { PublicGameView } from "./engine/game";
import type { DeckMotionStep } from "./engine/motionSteps";
import type { ClientRole, PublicCard, TargetRoll } from "./engine/types";

/** Messages client → room */
export type ClientMessage =
  | { type: "hello"; role: ClientRole; token: string }
  | { type: "intent"; intent: GameIntent }
  | { type: "deck-helper"; id: string; helper: DeckHelper };

/** Developer-console calls, accepted only by a Worker with local deck helpers enabled. */
export type DeckHelper =
  | { name: "Defer" | "Undefer" | "CheckCategories" }
  | { name: "PromptPlayerModal"; prompt: string; inputType: "text" | "buttons"; selectOptions?: string[]; selectCount?: number }
  | { name: "CreateStorytellerNotice"; player: string; project: string; notice: string }
  | { name: "RequireFlips"; count: number }
  | { name: "ReconcileCardEffects"; cardId: string }
  | { name: "RefreshBoard"; reshuffle: boolean; minFaceDown?: number }
  | { name: "CheckAutoEnd"; isForcing: boolean }
  | { name: "RevalueCard"; slot: number; value: number | null }
  | { name: "EnhanceCard" | "NegateCard"; slot: number; isReversing: boolean }
  | { name: "DiscardCard"; slot: number };

export type DeckHelperResult = boolean | string | PublicCard[] | null;

export type GameIntent =
  | { op: "flip"; cardId: string }
  | { op: "answer"; text: string }
  | { op: "stop" }
  | { op: "confirmEnd" }
  | { op: "cancelConfirm" }
  | { op: "resume" }
  | { op: "forceSelect" }
  | { op: "toggleSelect"; cardId: string }
  | { op: "clearSelection" }
  | { op: "enhance"; cardId: string }
  | { op: "negate"; cardId: string }
  | { op: "discard"; cardId: string }
  | { op: "setValue"; cardId: string; value: number }
  | { op: "pickRandomSelected" }
  | { op: "adjust"; delta: number }
  | { op: "setAdjust"; value: number }
  | { op: "setMargin"; value: number }
  | { op: "toggleAutoDiscard" }
  /** @deprecated legacy single-select; kept only if old clients linger */
  | { op: "select"; cardId: string | null }
  | { op: "random"; mode: "all" | "normal" | "enhanced" };

/** Messages room → client */
export type ServerMessage =
  | { type: "state"; view: PublicGameView; role: ClientRole; sessionId?: string; steps?: DeckMotionStep[] }
  | { type: "error"; message: string }
  | { type: "deck-helper-result"; id: string; result?: DeckHelperResult; error?: string }
  | { type: "ended"; view: PublicGameView; sessionId?: string; steps?: DeckMotionStep[] };

export interface CreateRoomRequest {
  target: TargetRoll;
  hostSecret: string;
}

export interface CreateRoomResponse {
  roomId: string;
  stUrl: string;
  playerUrl: string;
  stToken: string;
  playerToken: string;
}
