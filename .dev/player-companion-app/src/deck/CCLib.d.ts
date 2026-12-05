export const CCLib: {
  SpotlightCards: (cardSlots?: number | number[]) => Promise<void>;
  SelectRandomCard: (cardSlots?: number | number[]) => Promise<number | null>;
  SetupSpotlights: typeof SetupSpotlights;
  GetLocks: () => { endGame: boolean; flip: boolean };
  SubscribeLocks: (listener: () => void) => () => void;
  Lock: (action?: "EndGame" | "FlipCard") => void;
  Unlock: (action?: "EndGame" | "FlipCard") => void;
  SetBanner: (text: string) => void;
  ShowBanner: (duration?: number) => Promise<void>;
  HideBanner: () => Promise<void>;
  PromptSelectCard: (cardSlots?: number | number[]) => Promise<number | null>;
  ChooseSpotlitSlot: (slot: number) => boolean;
  CancelCardPrompt: () => boolean;
};

declare function SetupSpotlights(
  grid: HTMLElement,
  overlay: HTMLElement,
  brightnessOverlay: HTMLElement,
  banner?: HTMLElement | null,
): {
  setSlots: (slots: number[], hasTemporarySpotlight?: boolean) => Promise<void>;
  disconnect: () => void;
};

declare global {
  interface Window {
    CCLib: typeof CCLib;
  }
}
