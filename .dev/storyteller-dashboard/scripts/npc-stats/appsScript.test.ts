import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { WRITE_HEADERS } from "./sheetWrite.ts";
import type { SheetWriteRow, WriteReply } from "./sheetWriter.ts";

const source = readFileSync(fileURLToPath(import.meta.url).replace(/appsScript\.test\.ts$/, "apps-script/Code.gs"), "utf8");
const fixture = () => {
  const tabs: Record<string, string[][]> = {
    CHARACTERS: [["API Key", "Variant Of", "Is PC", ...WRITE_HEADERS], ["speaker", "", "FALSE"]],
    GENERICS: [["API Key", "Stat Profile"], ["extra_01", "crowd"], ["extra_02", "crowd"]],
    "STAT PROFILES": [["Profile Key", "Tier", ...WRITE_HEADERS.filter(h => h !== "Generation" && h !== "Advantages")],
      ["crowd", "Weak"], ["crowd", "Gifted"]]
  };
  const getSheetByName = (tab: string) => ({
    getDataRange: () => ({ getDisplayValues: () => tabs[tab] }),
    getRange: (row: number, col: number) => ({
      getDisplayValue: () => tabs[tab]![row - 1]![col - 1] ?? "",
      getFormula: () => "",
      setNumberFormat: () => {},
      setValue: (value: string) => { tabs[tab]![row - 1]![col - 1] = value; }
    })
  });
  const write = runInNewContext(source + "\nwrite", {
    SpreadsheetApp: { getActive: () => ({ getSheetByName }), flush: () => {} }
  }) as (rows: SheetWriteRow[], dryRun: boolean) => WriteReply;
  return { tabs, write };
};

const change = (key: string, text: string): SheetWriteRow => ({
  key, ...(key.startsWith("extra") ? { tier: "gifted" } : {}),
  expected: { "RP Notes": "" }, cells: { "RP Notes": text }
});

describe("bound NPC writer", () => {
  it("routes generic edits through GENERICS to the right shared tier and deduplicates identical changes", () => {
    const { write, tabs } = fixture();
    const rows = [change("speaker", "Named"), change("extra_01", "Shared"), change("extra_02", "Shared")];
    expect(write(rows, true).changes).toHaveLength(2);
    expect(write(rows, false).changes).toHaveLength(2);
    expect(tabs.CHARACTERS![1]!.at(-1)).toBe("Named");
    expect(tabs["STAT PROFILES"]![1]).toEqual(["crowd", "Weak"]);
    expect(tabs["STAT PROFILES"]![2]!.at(-1)).toBe("Shared");
  });
  it("rejects disagreeing aliases and late Sheet edits before writing any cells", () => {
    const { write, tabs } = fixture();
    expect(() => write([change("extra_01", "A"), change("extra_02", "B")], false)).toThrow(/two Dashboard edits/);
    write([change("extra_01", "New")], false);
    expect(() => write([change("speaker", "Named"), change("extra_02", "Other")], false)).toThrow(/Other.*New/);
    expect(tabs.CHARACTERS![1]).toEqual(["speaker", "", "FALSE"]);
  });
});
