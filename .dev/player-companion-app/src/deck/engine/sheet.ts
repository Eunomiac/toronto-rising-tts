/**
 * The slice of a chronicle snapshot a deck prompt can ask about.
 * Status focus, convictions, tenets, and disciplines.
 */

export interface DeckStatus {
  focus: string;
  label: string;
  dots: number;
}

export interface DeckDiscipline {
  name: string;
  powers: string[];
}

export interface DeckSheet {
  sessionNum?: number;
  presentDay?: { year: number; month: number; day: number };
  status: DeckStatus[];
  convictions: string[];
  tenets: string[];
  disciplines: DeckDiscipline[];
  conditions?: { id: string; title: string }[];
  domainBenefits?: { id: string; label: string; tier?: "minor" | "major" | "full" }[];
}

const DISCIPLINE_LABELS: Record<string, string> = {
  animalism: "Animalism",
  auspex: "Auspex",
  bloodSorcery: "Blood Sorcery",
  celerity: "Celerity",
  dominate: "Dominate",
  fortitude: "Fortitude",
  obfuscate: "Obfuscate",
  oblivion: "Oblivion",
  potence: "Potence",
  presence: "Presence",
  protean: "Protean",
};

const DISCIPLINE_ORDER = Object.keys(DISCIPLINE_LABELS);

export const EMPTY_SHEET: DeckSheet = {
  status: [],
  convictions: [],
  tenets: [],
  disciplines: [],
};

export type StatusDecision =
  | { kind: "none" }
  | { kind: "highest"; focus: string }
  | { kind: "tied"; rows: DeckStatus[] };

/** Guilt By Association: ask only when two or more Status advantages share the highest rating. */
export function statusDecision(status: readonly DeckStatus[]): StatusDecision {
  if (status.length === 0) return { kind: "none" };
  const top = Math.max(...status.map((row) => row.dots));
  const rows = status.filter((row) => row.dots === top);
  const first = rows[0];
  if (!first) return { kind: "none" };
  if (rows.length === 1) return { kind: "highest", focus: first.focus || first.label };
  return { kind: "tied", rows };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function disciplineName(key: string): string {
  return DISCIPLINE_LABELS[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

/** Read one character's prompt lists out of a companion chronicle snapshot. */
export function sheetFromChronicle(doc: unknown, charKey: string): DeckSheet {
  if (!isRecord(doc)) return { ...EMPTY_SHEET };
  const advantages = isRecord(doc.advantages) ? doc.advantages[charKey] : undefined;
  const status: DeckStatus[] = [];
  if (Array.isArray(advantages)) {
    for (const row of advantages) {
      if (!isRecord(row) || asString(row.name).toLowerCase() !== "status") continue;
      const focus = asString(row.focus);
      const label = asString(row.label) || (focus ? `Status (${focus})` : "Status");
      const dots = typeof row.free === "number" ? row.free : 0;
      status.push({ focus: focus || label, label, dots });
    }
  }
  const pcs = isRecord(doc.pcs) ? doc.pcs[charKey] : undefined;
  const pc = isRecord(pcs) ? pcs : {};
  const conditions = Array.isArray(pc.beastDebilitation) ? pc.beastDebilitation.flatMap((row) => {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.title !== "string" ||
        !["theBeast", "debilitation"].includes(String(row.displayType))) return [];
    return [{ id: row.id, title: row.title }];
  }) : undefined;
  const domainBenefits: DeckSheet["domainBenefits"] = Array.isArray(pc.domainControl) ? pc.domainControl.flatMap((row) => {
    if (!isRecord(row) || typeof row.district !== "string" || row.isSuspended) return [];
    const tier = row.tier;
    if (tier !== "minor" && tier !== "major" && tier !== "full") return [];
    return [{ id: row.district, label: row.district, tier }];
  }) : undefined;
  const convictions = Array.isArray(pc.convictions)
    ? pc.convictions.filter((line): line is string => typeof line === "string" && line !== "")
    : [];
  const tenets: string[] = [];
  if (isRecord(doc.chronicleTenets)) {
    for (const tenet of Object.values(doc.chronicleTenets)) {
      if (!isRecord(tenet)) continue;
      const title = asString(tenet.title);
      if (title) tenets.push(title);
    }
  }
  const rawDiscs = Array.isArray(pc.disciplines) ? pc.disciplines : [];
  const disciplines: DeckDiscipline[] = rawDiscs
    .flatMap((row) => {
      if (!isRecord(row)) return [];
      const key = asString(row.key);
      const base = typeof row.base === "number" ? row.base : 0;
      if (!key || base <= 0) return [];
      const powers = Array.isArray(row.powers)
        ? row.powers.filter((name): name is string => typeof name === "string" && name !== "")
        : [];
      return [{ key, name: disciplineName(key), powers }];
    })
    .sort((a, b) => DISCIPLINE_ORDER.indexOf(a.key) - DISCIPLINE_ORDER.indexOf(b.key))
    .map(({ name, powers }) => ({ name, powers }));
  const sessionNum = typeof doc.sessionNum === "number" && Number.isSafeInteger(doc.sessionNum) ? doc.sessionNum : undefined;
  const day = doc.presentDay;
  const presentDay = isRecord(day) && typeof day.year === "number" && typeof day.month === "number" && typeof day.day === "number"
    ? { year: day.year, month: day.month, day: day.day } : undefined;
  return { status, convictions, tenets, disciplines, conditions, domainBenefits, sessionNum, presentDay };
}
