import type { PublicGameView } from "./engine/game";
import type { DeckHelper, DeckHelperResult } from "./protocol";

type PublicCard = NonNullable<PublicGameView["slots"][number]>;

export const CCLib: {
  TrackMotion: (animation: Promise<void> | undefined) => void;
  WaitForMotion: () => Promise<void>;
  AnimateDiscard: (slot: number) => Promise<void>;
  BindRoomHelpers: (run: (helper: DeckHelper) => Promise<DeckHelperResult | undefined>) => () => void;
  Defer: () => Promise<void>;
  Undefer: () => Promise<void>;
  RequireFlips: (count: number) => Promise<PublicCard[] | null>;
  ReconcileCardEffects: (cardId: string) => Promise<void>;
  RefreshBoard: (reshuffle?: boolean, minFaceDown?: number) => Promise<boolean>;
  CheckAutoEnd: (isForcing?: boolean) => Promise<boolean>;
  CheckCategories: () => Promise<void>;
  PromptPlayerModal: (prompt: string, inputType: "text" | "buttons", selectOptions?: string[], selectCount?: number) => Promise<string>;
  CreateStorytellerNotice: (player: string, project: string, notice: string) => Promise<void>;
  RevalueCard: (slot: number, value: number | null) => Promise<void>;
  EnhanceCard: (slot: number, isReversing?: boolean) => Promise<void>;
  NegateCard: (slot: number, isReversing?: boolean) => Promise<void>;
  DiscardCard: (slot: number) => Promise<void>;
  SpotlightCards: (cardSlots?: number | number[]) => Promise<void>;
  SelectRandomCard: (cardSlots?: number | number[]) => Promise<PublicCard | null>;
  AnimateRandomCard: (cardSlots: number[], winner: number, subtext?: string) => Promise<PublicCard | null>;
  SetupSpotlights: typeof SetupSpotlights;
  GetLocks: () => { endGame: boolean; flip: boolean };
  SubscribeLocks: (listener: () => void) => () => void;
  Lock: (action?: "EndGame" | "FlipCard") => void;
  Unlock: (action?: "EndGame" | "FlipCard") => void;
  SetBanner(text: string, subtext?: string, sourceSlot?: number): void;
  SetBanner(text: string, sourceSlot?: number): void;
  ShowBanner: (duration?: number, sourceSlot?: number) => Promise<void>;
  HideBanner: () => Promise<void>;
  PromptSelectCard: (cardSlots?: number | number[], sourceSlot?: number, subtext?: string) => Promise<PublicCard | null>;
  ShowPromptSource: (slot?: number) => (() => void) | undefined;
  FlashCard: (slotNum?: number) => Promise<void>;
  ChooseSpotlitSlot: (slot: number) => boolean;
  CancelCardPrompt: () => boolean;
};

declare function SetupSpotlights(
  grid: HTMLElement,
  overlay: HTMLElement,
  brightnessOverlay: HTMLElement,
  banner?: HTMLElement | null,
  getCards?: () => (PublicCard | null)[],
  getLastCardId?: () => string | null,
): {
  setSlots: (slots: number[], closeDuration?: number) => Promise<void>;
  disconnect: () => void;
};

declare global {
  interface Window {
    CCLib: typeof CCLib;
  }
}
