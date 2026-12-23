import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HungerFrenzyDroplet, HungerFrenzyLines } from "./hungerFrenzyDroplet";
import { STARVING_DECAY_NOTE } from "./hungerFrenzyCue";

describe("HungerFrenzyDroplet", () => {
  it("stays hidden at Hunger 3 for a standard vampire", () => {
    const { container } = render(<HungerFrenzyDroplet hunger={3} />);
    expect(container.querySelector(".lab-hunger-frenzy")).toBeNull();
  });

  it("shows the hungry droplet at Hunger 3 when Starving Decay is active", () => {
    render(<HungerFrenzyDroplet hunger={3} starvingDecay />);
    expect(screen.getByLabelText("Hunger 3 frenzy cues")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
  });
});

describe("HungerFrenzyLines", () => {
  it("shows only the Starving Decay note at Hunger 3", () => {
    render(<HungerFrenzyLines hunger={3} starvingDecay />);
    expect(screen.getByText(`• ${STARVING_DECAY_NOTE}`)).toBeTruthy();
    expect(screen.queryByText(/Sight of Open Wound/)).toBeNull();
  });

  it("keeps the standard frenzy lines and adds Starving Decay at Hunger 4", () => {
    render(<HungerFrenzyLines hunger={4} starvingDecay />);
    expect(screen.getByText(/Sight of Open Wound/)).toBeTruthy();
    expect(screen.getByText(`• ${STARVING_DECAY_NOTE}`)).toBeTruthy();
  });
});
