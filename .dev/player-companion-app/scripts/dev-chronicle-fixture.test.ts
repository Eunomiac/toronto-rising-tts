import { describe, expect, it } from "vitest";
import { sheetFromChronicle } from "../src/deck/engine/sheet";
import { devChronicleFixture } from "./dev-chronicle-fixture";

describe("dev chronicle stock", () => {
  const doc = devChronicleFixture("tts-tr");

  it("copies each character's convictions and disciplines", () => {
    expect(doc.pcs.aishe?.convictions).toContain("Keep Every Door Open");
    expect(doc.pcs.blackCaesar?.convictions.length).toBeGreaterThan(0);
    const aishePowers = doc.pcs.aishe?.disciplines.find((row) => row.key === "auspex")?.powers ?? [];
    expect(aishePowers).toContain("Heightened Senses");
    expect(doc.pcs.fomorach?.disciplines.some((row) => row.key === "protean" && row.base === 3)).toBe(true);
  });

  it("copies chronicle tenets and Status focuses", () => {
    expect(doc.chronicleTenets.torontoMustRise?.title).toBe("Toronto Must Rise");
    const sheet = sheetFromChronicle(doc, "aishe");
    expect(sheet.status.map((row) => row.focus)).toEqual(["Camarilla", "Clan Malkavian"]);
    expect(sheet.tenets).toContain("The Traditions Must Be Upheld");
    expect(sheet.disciplines.map((row) => row.name)).toContain("Dominate");
  });
});