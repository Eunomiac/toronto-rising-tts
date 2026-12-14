/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("./chronicleStore.js", () => ({
  readChronicle: vi.fn(),
}));

import { readChronicle } from "./chronicleStore.js";
import { loadDeckSheet } from "./deckSheet";

describe("loadDeckSheet session number (pin 41)", () => {
  it("keeps the offline fixture session number when the live chronicle omits it", async () => {
    vi.mocked(readChronicle).mockResolvedValue({
      schemaVersion: 1,
      sessionCode: "tts-tr",
      updatedAt: "2026-01-01T00:00:00.000Z",
      source: "live",
      presentDay: { year: 2026, month: 9, day: 22 },
      sources: [],
      pcs: {},
      coterie: { domainControl: [] },
      advantages: {},
      projects: [],
      compulsions: { clans: {}, names: [] },
      chronicleTenets: {},
    });
    const sheet = await loadDeckSheet({} as never, "lordLucien");
    expect(sheet.sessionNum).toBe(4);
  });

  it("prefers the live chronicle session number when present", async () => {
    vi.mocked(readChronicle).mockResolvedValue({
      schemaVersion: 1,
      sessionCode: "tts-tr",
      sessionNum: 12,
      updatedAt: "2026-01-01T00:00:00.000Z",
      source: "live",
      presentDay: { year: 2026, month: 9, day: 22 },
      sources: [],
      pcs: {},
      coterie: { domainControl: [] },
      advantages: {},
      projects: [],
      compulsions: { clans: {}, names: [] },
      chronicleTenets: {},
    });
    const sheet = await loadDeckSheet({} as never, "aishe");
    expect(sheet.sessionNum).toBe(12);
  });
});
