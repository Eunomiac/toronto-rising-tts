import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { HuntRoller } from "./glance";
import type { HuntConfirm } from "./rolls/commands";

vi.mock("./chronicleSheets", () => ({
  useChronicleLocations: () => ({
    data: {
      districts: [{ key: "d", name: "District", resonances: [{ type: "ischemic", up: true }, { type: "sanguine", up: false }] }],
      sites: [{ key: "s", title: "Site", resonances: [{ type: "melancholic", up: false }] }]
    }
  })
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("forces the cheated flavor and intensity while keeping the spin and broadcast path", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(performance.now() + 3000);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const onConfirm = vi.fn<(hunt: HuntConfirm) => void>();
  const fonts = Object.getOwnPropertyDescriptor(document, "fonts");
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
  try {
    const { container } = render(
      <div className="lab-canvas">
        <HuntRoller location={{ districtKey: "d", siteKey: "s" }} pcs={[{ name: "Hunter", color: "Pink" }]} onConfirm={onConfirm} />
      </div>
    );
    Object.defineProperty(container.firstElementChild, "offsetParent", { value: document.body });
    fireEvent.click(screen.getByTitle(/^Cheat:/));
    fireEvent.click(screen.getByTitle(/^Choleric: click to force/));
    fireEvent.click(screen.getByTitle(/^Intense: click to force/));
    fireEvent.click(screen.getByTitle("Roll for resonance"));
    fireEvent.click(screen.getByTitle(/^Broadcast Hunter|^Pick the hunting/));
    fireEvent.click(screen.getByText("Hunter"));
    expect(onConfirm.mock.calls[0]?.[0]).toMatchObject({
      color: "Pink",
      flavor: "Choleric",
      intensity: "intense"
    });
  } finally {
    if (fonts) Object.defineProperty(document, "fonts", fonts);
    else Reflect.deleteProperty(document, "fonts");
  }
});

it("broadcasts the original hunt odds and draws even if the scene changes before confirmation", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(performance.now() + 3000);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const onConfirm = vi.fn<(hunt: HuntConfirm) => void>();
  const panel = (location: { districtKey: string; siteKey: string } | null) => (
    <div className="lab-canvas">
      <HuntRoller location={location} pcs={[{ name: "Hunter", color: "Pink" }]} onConfirm={onConfirm} />
    </div>
  );
  const fonts = Object.getOwnPropertyDescriptor(document, "fonts");
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
  try {
    const { container, rerender } = render(panel({ districtKey: "d", siteKey: "s" }));
    Object.defineProperty(container.firstElementChild, "offsetParent", { value: document.body });
    await act(async () => {
      fireEvent.click(screen.getByTitle(/^Ischemic /));
    });
    fireEvent.click(screen.getByText("Hunter"));
    fireEvent.click(screen.getByTitle(/^Normal win/));
    for (let i = 0; i < 3; i++) fireEvent.keyDown(screen.getByTitle(/^Margin on/), { key: "ArrowUp" });
    // Spin draws intensity first, then flavor (cheat forcing needs the intensity before the flavor).
    vi.spyOn(Math, "random").mockReturnValueOnce(0.92).mockReturnValueOnce(0.42);
    fireEvent.click(screen.getByTitle("Roll for resonance"));
    rerender(panel(null));
    expect(screen.getByText("District · Site")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle(/^Broadcast Hunter/));
    expect(screen.getByText("No location (Downtime)")).toBeInTheDocument();
    const hunt = onConfirm.mock.calls[0]?.[0];
    expect(hunt).toMatchObject({
      color: "Pink", margin: 3, outcome: "critical", location: "District · Site",
      flavor: "Ischemic", intensity: "acute",
      modifiers: [{ type: "ischemic", up: true }, { type: "sanguine", up: false }, { type: "melancholic", up: false }],
      flavorBar: { draw: 0.42 }, intensityBar: { draw: 0.92 }
    });
    expect(hunt?.flavorBar.segments.map(s => s.label)).toEqual(["Choleric", "Melancholic", "Phlegmatic", "Sanguine", "Ischemic"]);
    expect(hunt?.flavorBar.segments[4]?.chance).toBeCloseTo(0.95, 10);
    expect(hunt?.intensityBar.segments[3]?.chance).toBeCloseTo(0.17156, 5);
  } finally {
    if (fonts) Object.defineProperty(document, "fonts", fonts);
    else Reflect.deleteProperty(document, "fonts");
  }
});
