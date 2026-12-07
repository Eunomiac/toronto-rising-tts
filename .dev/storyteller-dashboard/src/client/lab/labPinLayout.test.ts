import { describe, expect, it } from "vitest";
import { cardMaxHeight, fitCardTop } from "./labPinLayout";

describe("fitCardTop", () => {
  const margin = 8;
  const height = 180;
  const view = 400;

  it("leaves a card that already fits where its pin is", () => {
    expect(fitCardTop(40, height, 0, view, margin)).toBe(40);
  });

  it("lifts a card that would run past the bottom of the visible panel", () => {
    expect(fitCardTop(1100, height, 800, view, margin)).toBe(800 + view - margin - height);
  });

  it("does not pull a card above the visible top", () => {
    expect(fitCardTop(10, height, 100, view, margin)).toBe(108);
  });

  it("pins a card taller than the panel to the top margin", () => {
    expect(fitCardTop(500, 900, 200, view, margin)).toBe(208);
    expect(cardMaxHeight(view, margin)).toBe(view - margin * 2);
  });
});
