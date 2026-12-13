import { describe, expect, it, vi } from "vitest";
import { assignmentNotes, fillPlayAsSheets } from "./pcAsNpcFill";
import { EMPTY_STAT_BLOCK } from "../shared/npcStats";

vi.mock("./sheetExports.js", () => ({
  exportRecords: (name: string) => name === "CHARACTERS_NAMED"
    ? [{ "API Key": "named", Name: "Named", "RP Notes": "From Sheet" }]
    : ["Weak", "Gifted"].map(Tier => ({ "API Key": "extra_01", Tier, Label: "Extra", "RP Notes": Tier }))
}));

describe("assigning a player", () => {
  it("formats permanent notes first and keeps the blank cases clean", () => {
    expect(assignmentNotes("<p><strong>Quiet</strong> &amp; <em>cold</em></p><p>Watch</p>", " Tonight ")).toBe("<b>Quiet</b> & <i>cold</i>\n\nWatch\n\nTonight");
    expect(assignmentNotes("", "Only tonight")).toBe("Only tonight");
    expect(assignmentNotes("First\nSecond")).toBe("First\n\nSecond");
  });
  it("uses current tier edits on replay, honors a clear and resolves kept NPCs", () => {
    const stats = {
      "generic:extra_01": { gifted: { ...EMPTY_STAT_BLOCK, roleplayNotes: "<p>Edited</p>" } },
      "kept:one": { named: { ...EMPTY_STAT_BLOCK, roleplayNotes: "Kept" } },
      named: { named: { ...EMPTY_STAT_BLOCK, health: 5 } }
    };
    const request = { key: "extra_01", tier: "gifted" as const, roleplayNotesTemp: "Tonight" };
    const sheets = fillPlayAsSheets([request, { key: "named" }], stats);
    expect(sheets.extra_01?.npc_roleplay_notes?.text).toBe("Edited\n\nTonight");
    expect(sheets.named?.npc_roleplay_notes?.active).toBe(false);
    expect(fillPlayAsSheets([{ ...request, keptId: "one" }], stats).extra_01?.npc_roleplay_notes?.text).toBe("Kept\n\nTonight");
    expect(fillPlayAsSheets([request], {}).extra_01?.npc_roleplay_notes?.text).toBe("Gifted\n\nTonight");
  });
});
