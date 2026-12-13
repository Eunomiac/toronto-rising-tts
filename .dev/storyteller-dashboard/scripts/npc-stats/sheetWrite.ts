import type { NpcPower, NpcStatBlock } from "../../src/shared/npcStats.ts";
import { parseStatRecord, type DisciplinePowerLookup, type SheetRecord } from "./sheet.ts";

export const WRITE_HEADERS = [
  "Kind", "Clan", "Generation", "Rank", "Blood Potency", "Humanity", "Difficulty", "Health", "Willpower",
  "Phy", "Soc", "Men", "Pow", "Exceptional Pools", "Attacks", "Powers", "Advantages", "RP Notes"
] as const;

export type WritePlan = {
  readonly cells: Readonly<Record<string, string | number>>;
  readonly problems: readonly string[];
  readonly expected: Readonly<Record<string, string>>;
};

const EMPTY = "~";
const STANDARD_TEXT: Readonly<Record<string, string>> = { physical: "Phy", social: "Soc", mental: "Men", supernatural: "Pow" };
const GENERATIONS = [
  "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh",
  "Twelfth", "Thirteenth", "Fourteenth", "Fifteenth", "Sixteenth", "Seventeenth"
] as const;

const poolName = (block: NpcStatBlock, ref: string): string => {
  if (ref.startsWith("ex:")) return block.exceptional.find((pool) => `ex:${pool.id}` === ref)?.name ?? "";
  if (ref.startsWith("atk:")) return block.attacks.find((attack) => `atk:${attack.id}` === ref)?.name ?? "";
  return STANDARD_TEXT[ref] ?? "";
};
const traitText = (value: { readonly traits?: readonly [string, string] }): string =>
  value.traits?.filter(Boolean).join("+") ?? "";
const powerText = (block: NpcStatBlock, power: NpcPower): string => {
  const cost = block.kind === "vampire" || block.kind === "ghoul" ? `-${power.rouse}` : "";
  const pool = poolName(block, power.pool);
  const traits = traitText(power);
  return `${power.level}${cost}:${power.name}${pool ? `=${pool}` : ""}${traits ? `:${traits}` : ""}${power.difficulty ? `_${power.difficulty}` : ""}`;
};
const value = (block: NpcStatBlock, header: (typeof WRITE_HEADERS)[number]): string | number => {
  switch (header) {
    case "RP Notes": return block.roleplayNotes || "";
    case "Kind": return block.kind ? block.kind[0]!.toUpperCase() + block.kind.slice(1) : EMPTY;
    case "Clan": return block.kind === "vampire" ? block.clan ?? EMPTY : EMPTY;
    case "Generation": return block.generation ? GENERATIONS[block.generation - 1] ?? EMPTY : EMPTY;
    case "Rank": return block.rank ?? EMPTY;
    case "Blood Potency": return block.bloodPotency ?? EMPTY;
    case "Humanity": return block.humanity ?? EMPTY;
    case "Difficulty": return block.difficultyStrong === undefined || block.difficultyWeak === undefined
      ? EMPTY : `${block.difficultyStrong}/${block.difficultyWeak}`;
    case "Health": return block.health ?? EMPTY;
    case "Willpower": return block.willpower ?? EMPTY;
    case "Phy": return block.physical ?? EMPTY;
    case "Soc": return block.social ?? EMPTY;
    case "Men": return block.mental ?? EMPTY;
    case "Pow": return block.supernatural ?? EMPTY;
    case "Exceptional Pools": return block.exceptional.map((pool) => `${pool.name}${traitText(pool) ? `:${traitText(pool)}` : ""}`).join("|") || EMPTY;
    case "Attacks": return block.attacks.map((attack) => {
      const traits = traitText(attack);
      return `${attack.name}=${poolName(block, attack.pool)}${attack.bonus < 0 ? "" : "+"}${attack.bonus}${traits ? `:${traits}` : ""}`;
    }).join("|") || EMPTY;
    case "Powers": return block.powers.map((category) => {
      const dots = category.dots ?? Math.max(0, ...category.powers.map((power) => power.level));
      return `${category.name} ${dots} (${category.powers.map((power) => powerText(block, power)).join(",")})`;
    }).join("|") || EMPTY;
    case "Advantages": return block.advantages?.map((advantage) => advantage.name).join("|") || EMPTY;
  }
};

const conflict = (header: string, dashboard: unknown, sheet: unknown): string =>
  header + " conflict. Dashboard = " + JSON.stringify(dashboard) + " | Sheet = " + JSON.stringify(sheet);

/**
 * Compare semantic cell values so a reimported pool ID, alternate notation or blank
 * marker cannot produce a spurious write. A legacy queue has no trustworthy base.
 */
export const planRowWrite = (
  key: string, block: NpcStatBlock, current: SheetRecord, catalogue: DisciplinePowerLookup | undefined,
  base: NpcStatBlock | null, named = true
): WritePlan => {
  const problems: string[] = [];
  const cells: Record<string, string | number> = {};
  const expected: Record<string, string> = {};
  try {
    const remote = parseStatRecord(current, key, named, catalogue);
    if ((block.difficultyStrong === undefined) !== (block.difficultyWeak === undefined)) {
      problems.push("Difficulty needs both exceptional and general values");
    }
    for (const header of WRITE_HEADERS) {
      const local = value(block, header);
      const sheet = value(remote, header);
      if (local === sheet || (base && local === value(base, header))) continue;
      if (!base || value(base, header) !== sheet || !(header in current)) {
        problems.push(conflict(header, local, current[header] ?? "(no matching column)"));
        continue;
      }
      // An empty variant cell inherits its parent's value. Use ~ to explicitly clear it.
      cells[header] = header === "RP Notes" && !local && current["Variant Of"] ? EMPTY : local;
      expected[header] = current[header] ?? "";
    }
    // These notes combine several source columns, so there is no reversible single-cell write.
    if (block.notes !== base?.notes && block.notes !== remote.notes) {
      problems.push(conflict("Notes (derived from powers and Special Abilities)", block.notes ?? "", remote.notes ?? ""));
    }
    if (!problems.length) {
      const merged = { ...current, ...Object.fromEntries(Object.entries(cells).map(([h, v]) => [h, String(v)])) };
      const reparsed = parseStatRecord(merged, key, named, catalogue);
      for (const header of WRITE_HEADERS) {
        const intended = value(header in cells ? block : remote, header);
        if (intended !== value(reparsed, header)) {
          problems.push(conflict(header + " cannot round-trip", intended, current[header]));
        }
      }
    }
  } catch (reason) {
    problems.push("Cannot merge this row. " + String(reason) + " " + conflict("Stats", block, current));
  }
  return problems.length ? { cells: {}, expected: {}, problems } : { cells, expected, problems };
};
