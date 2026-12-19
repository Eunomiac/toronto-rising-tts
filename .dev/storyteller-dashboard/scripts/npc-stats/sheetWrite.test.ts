import { describe, expect, it } from "vitest";
import { parseStatRecord, type SheetRecord } from "./sheet.ts";
import { planRowWrite, WRITE_HEADERS } from "./sheetWrite.ts";

const row: SheetRecord = {
  Kind: "Mortal", Clan: "", Generation: "~", Rank: "~", "Blood Potency": "~", Humanity: "~",
  Difficulty: "3/2", Health: "5", Willpower: "4", Phy: "4", Soc: "3", Men: "5", Pow: "~",
  "Exceptional Pools": "Investigation:Intelligence+Investigation", Attacks: "Fists=Phy+0:Strength+Brawl",
  Powers: "~", Advantages: "Resources 2", "Ancilla Power(s)": "~", "Elder Power(s)": "~",
  "Methuselah Power(s)": "~", "Special Abilities": "~"
};

describe("Sheet write-back", () => {
  it("serializes the new notation and round-trips it", () => {
    const block = parseStatRecord(row, "detective", true);
    const edited = { ...block, difficultyStrong: 4, exceptional: block.exceptional.map((pool) => ({ ...pool, dice: 8 })),
      advantages: [...(block.advantages ?? []), { id: "extra", name: "Contacts 3" }] };
    const plan = planRowWrite("detective", edited, row, undefined, block);
    expect(plan.problems).toEqual([]);
    expect(plan.cells).toMatchObject({ Difficulty: "4/2", Advantages: "Resources 2|Contacts 3" });
    expect(plan.cells["Exceptional Pools"]).toBeUndefined();
  });

  it("merges unrelated Sheet edits without rewriting fields or changing notation", () => {
    const base = parseStatRecord(row, "detective", true);
    const edited = { ...base, health: 6, roleplayNotes: "<p>Ask <em>why</em>.</p>" };
    const plan = planRowWrite("detective", edited, { ...row, Willpower: "7", "RP Notes": "" }, undefined, base);
    expect(plan.problems).toEqual([]);
    expect(plan.cells).toEqual({ Health: 6, "RP Notes": edited.roleplayNotes });
    expect(plan.expected).toEqual({ Health: "5", "RP Notes": "" });
  });

  it("retains both sides of a conflict, and accepts matching concurrent edits", () => {
    const base = parseStatRecord(row, "detective", true);
    const edited = { ...base, health: 7, mental: 6 };
    const conflict = planRowWrite("detective", edited, { ...row, Health: "8" }, undefined, base);
    expect(conflict.cells).toEqual({});
    expect(conflict.problems[0]).toContain('Health conflict. Dashboard = 7 | Sheet = "8"');
    expect(planRowWrite("detective", edited, { ...row, Health: "7" }, undefined, base).cells).toEqual({ Men: 6 });
    expect(planRowWrite("detective", edited, row, undefined, null).problems.length).toBeGreaterThan(0);
  });

  it("round trips multiline notes and explicit clears on a generic profile", () => {
    const profile = { ...row, "RP Notes": "Quiet\nObservant" };
    const base = parseStatRecord(profile, "extra", false);
    expect(base.roleplayNotes).toBe("<p>Quiet</p><p>Observant</p>");
    const { roleplayNotes, ...cleared } = base;
    const plan = planRowWrite("extra", cleared, profile, undefined, base, false);
    expect(plan.problems).toEqual([]);
    expect(plan.cells).toEqual({ "RP Notes": "" });
  });

  it("uses only headers permitted by the Apps Script", () => {
    expect(WRITE_HEADERS).toContain("Kind");
    expect(WRITE_HEADERS).toContain("Advantages");
    expect(WRITE_HEADERS).not.toContain("Type");
  });

  it("treats N/A as the same empty marker as ~ when planning a write", () => {
    const marked = { ...row, Powers: "N/A", Advantages: "N/A" };
    const block = parseStatRecord(marked, "detective", true);
    const plan = planRowWrite("detective", block, marked, undefined, block);
    expect(plan.problems).toEqual([]);
    expect(plan.cells).toEqual({});
  });

  it("keeps a named attack modifier when an unrelated field is saved", () => {
    const marked = { ...row, Attacks: "Fists (Prowess)=Investigation+Potence:Strength+Brawl", Powers: "N/A" };
    const block = parseStatRecord(marked, "detective", true);
    const edited = { ...block, health: 6 };
    const plan = planRowWrite("detective", edited, marked, undefined, block);
    expect(plan.problems).toEqual([]);
    expect(plan.cells).toEqual({ Health: 6 });
  });
});
