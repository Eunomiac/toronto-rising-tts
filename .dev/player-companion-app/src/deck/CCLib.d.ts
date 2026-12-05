export const CCLib: {
  SpotlightCards: (cardSlots?: number | number[]) => Promise<void>;
  SelectRandomCard: (cardSlots?: number | number[]) => Promise<number | null>;
};

export function connectCardSpotlights(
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
