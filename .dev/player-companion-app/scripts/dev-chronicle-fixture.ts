/**
 * Offline chronicle fixture for local Vite when no Dashboard push has landed yet.
 * Lets Project Launch UI exercise present-day, skills, and advantages without wrangler.
 * Launch skills and specialties come from the repository PC sheet export.
 * Other traits are copied from the live table snapshot for local deck prompts.
 * Sources: lib/json/PCS.json and scripts/dev-chronicle-stock.json.
 */

import stock from "./dev-chronicle-stock.json" with { type: "json" };
import pcExport from "../../../lib/json/PCS.json" with { type: "json" };

const CHAR_KEYS = ["fomorach", "rashid", "lordLucien", "aishe", "blackCaesar"] as const;

type CharKey = (typeof CHAR_KEYS)[number];

const LABELS: Record<CharKey, { label: string; color: string }> = {
  fomorach: { label: "Fomórach", color: "Purple" },
  rashid: { label: "Rashid", color: "Blue" },
  lordLucien: { label: "Lord Lucien", color: "Orange" },
  aishe: { label: "Aishe", color: "Pink" },
  blackCaesar: { label: "Black Caesar", color: "Teal" },
};

type Adv = {
  name: string;
  focus: string;
  label: string;
  free: number;
  category: "backgrounds" | "merits";
};

const ADVANTAGES = stock.advantages as Record<CharKey, Adv[]>;

type Rating = { base?: number; temp?: number; disabled?: number; committed?: number };

function pcSlice(key: CharKey) {
  const sheet = pcExport.PCs[key];
  const skills = Object.fromEntries(Object.entries<Rating>(sheet.skills).map(([skill, rating]) => [
    skill, Math.max(0, (rating.base ?? 0) + (rating.temp ?? 0) - (rating.disabled ?? 0) - (rating.committed ?? 0)),
  ]));
  return {
    skills,
    specialties: sheet.specialties,
    clan: sheet.clan,
    convictions: stock.convictions[key] ?? [],
    disciplines: (stock.disciplines[key] ?? []).map((row) => ({
      key: row.key,
      base: row.base,
      powers: row.powers,
      rituals: [] as string[],
      ceremonies: [] as string[],
    })),
    beastDebilitation: [] as unknown[],
    touchstones: [] as unknown[],
    domainControl: [] as unknown[],
  };
}

export function devChronicleFixture(sessionCode: string) {
  const pcs = Object.fromEntries(CHAR_KEYS.map((key) => [key, pcSlice(key)]));
  const advantages = Object.fromEntries(CHAR_KEYS.map((key) => [key, ADVANTAGES[key]]));
  return {
    schemaVersion: 1 as const,
    sessionCode,
    sessionNum: 4,
    updatedAt: new Date().toISOString(),
    source: "offline" as const,
    presentDay: { year: 2026, month: 9, day: 22 },
    sources: [
      ...CHAR_KEYS.map((key) => ({
        key,
        label: LABELS[key].label,
        color: LABELS[key].color,
      })),
      { key: "coterie", label: "Coterie" },
    ],
    pcs,
    coterie: { domainControl: [] as unknown[] },
    advantages,
    projects: [] as unknown[],
    compulsions: { clans: {}, names: [] as string[] },
    chronicleTenets: stock.chronicleTenets,
  };
}
