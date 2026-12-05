export const CCLib: {
  SpotlightCards: (cardSlots?: number | number[]) => Promise<void>;
  SelectRandomCard: (cardSlots?: number | number[]) => Promise<number | null>;
  SetupSpotlights: typeof SetupSpotlights;
};

export function SetupSpotlights(
  grid: HTMLElement,
  overlay: HTMLElement,
  brightnessOverlay: HTMLElement,
): {
  setSlots: (slots: number[], hasTemporarySpotlight?: boolean) => Promise<void>;
  disconnect: () => void;
};

declare global {
  interface Window {
    CCLib: typeof CCLib;
  }
}
