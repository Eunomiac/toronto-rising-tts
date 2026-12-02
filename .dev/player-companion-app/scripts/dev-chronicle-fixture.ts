/**
 * Offline chronicle fixture for local Vite when no Dashboard push has landed yet.
 * Lets Project Launch UI exercise present-day, skills, and advantages without wrangler.
 */

const CHAR_KEYS = ["fomorach", "rashid", "lordLucien", "aishe", "blackCaesar"] as const;

type CharKey = (typeof CHAR_KEYS)[number];

const LABELS: Record<CharKey, { label: string; color: string; clan: string }> = {
  fomorach: { label: "Fomórach", color: "Purple", clan: "Gangrel" },
  rashid: { label: "Rashid", color: "Blue", clan: "Banu Haqim" },
  lordLucien: { label: "Lord Lucien", color: "Orange", clan: "Ventrue" },
  aishe: { label: "Aishe", color: "Pink", clan: "Ravnos" },
  blackCaesar: { label: "Black Caesar", color: "Teal", clan: "Ministry" },
};

const SKILL_DEFAULTS: Record<string, number> = {
  athletics: 1,
  brawl: 1,
  craft: 0,
  drive: 1,
  firearms: 1,
  larceny: 1,
  melee: 1,
  stealth: 2,
  survival: 1,
  animalKen: 0,
  etiquette: 1,
  insight: 2,
  intimidation: 1,
  leadership: 1,
  performance: 0,
  persuasion: 2,
  streetwise: 2,
  subterfuge: 2,
  academics: 1,
  awareness: 3,
  finance: 0,
  investigation: 2,
  medicine: 0,
  occult: 2,
  politics: 1,
  science: 0,
  technology: 1,
};

const ADVANTAGES: Record<CharKey, { name: string; focus: string; label: string; free: number }[]> = {
  fomorach: [
    { name: "Haven", focus: "", label: "Haven", free: 2 },
    { name: "Herd", focus: "", label: "Herd", free: 1 },
  ],
  rashid: [
    { name: "Contacts", focus: "Street", label: "Contacts (Street)", free: 2 },
    { name: "Resources", focus: "", label: "Resources", free: 1 },
  ],
  lordLucien: [
    { name: "Status", focus: "Camarilla", label: "Status (Camarilla)", free: 3 },
    { name: "Resources", focus: "", label: "Resources", free: 3 },
    { name: "Retainers", focus: "", label: "Retainers", free: 2 },
  ],
  aishe: [
    { name: "Status", focus: "", label: "Status", free: 2 },
    { name: "Allies", focus: "Pack", label: "Allies (Pack)", free: 2 },
    { name: "Haven", focus: "", label: "Haven", free: 1 },
    { name: "Influence", focus: "City Hall", label: "Influence (City Hall)", free: 4 },
  ],
  blackCaesar: [
    { name: "Influence", focus: "Docks", label: "Influence (Docks)", free: 2 },
    { name: "Resources", focus: "", label: "Resources", free: 2 },
  ],
};

function pcSlice(key: CharKey) {
  const meta = LABELS[key];
  return {
    skills: { ...SKILL_DEFAULTS },
    clan: meta.clan,
    convictions: [] as string[],
    disciplines: [] as unknown[],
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
    updatedAt: new Date().toISOString(),
    source: "offline" as const,
    presentDay: { year: 2026, month: 11, day: 30 },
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
    chronicleTenets: {},
  };
}
