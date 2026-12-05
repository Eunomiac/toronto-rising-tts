export const CCLib: {
  SpotlightCards: (cardSlots?: number | number[]) => Promise<void>;
};

export function connectCardSpotlights(grid: HTMLElement, overlay: HTMLElement): {
  setSlots: (slots: number[], hasTemporarySpotlight?: boolean) => Promise<void>;
  disconnect: () => void;
};

declare global {
  interface Window {
    CCLib: typeof CCLib;
  }
}
