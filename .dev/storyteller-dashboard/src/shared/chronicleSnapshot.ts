/**
 * Dashboard → companion chronicle snapshot (Merger R18 / U7a).
 * Built from live or offline PC + projects snapshots; pushed with x-host-secret.
 */

import { parseCompulsions, type Compulsions } from "./compulsionText.js";

export type DomainControlClaim = {
  readonly district: string;
  readonly tier: "minor" | "major" | "full";
  readonly isSuspended: boolean;
};

export type ChroniclePresentDay = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
};

export type ChronicleSnapshot = {
  readonly schemaVersion: 1;
  readonly sessionCode: string;
  readonly sessionNum?: number;
  readonly updatedAt: string;
  readonly source: "live" | "offline";
  readonly presentDay: ChroniclePresentDay | null;
  readonly sources: readonly { readonly key: string; readonly label: string; readonly color?: string }[];
  readonly pcs: Readonly<Record<string, {
    readonly skills: Readonly<Record<string, number>>;
    readonly specialties: readonly {
      readonly skill: string;
      readonly name: string;
      readonly type?: string;
      readonly decade?: number;
    }[];
    readonly clan: string;
    readonly convictions: readonly string[];
    readonly disciplines: readonly {
      readonly key: string;
      readonly base: number;
      readonly powers: readonly string[];
      readonly rituals: readonly string[];
      readonly ceremonies: readonly string[];
    }[];
    readonly beastDebilitation: readonly { readonly id: string; readonly title: string; readonly displayType: string }[];
    readonly touchstones: readonly { readonly key: string; readonly name: string }[];
    readonly domainControl: readonly DomainControlClaim[];
  }>>;
  readonly coterie: { readonly domainControl: readonly DomainControlClaim[] };
  readonly advantages: Readonly<Record<string, readonly {
    readonly name: string;
    readonly focus: string;
    readonly label: string;
    readonly free: number;
    readonly category: "backgrounds" | "merits";
  }[]>>;
  readonly projects: readonly {
    readonly id: string;
    readonly owner: string;
    readonly goal: string;
    readonly phase: string;
    readonly scope: number | null;
    readonly increment: string;
    readonly die: number | null;
    readonly startDate: ChroniclePresentDay | null;
    readonly endDate: ChroniclePresentDay | null;
    readonly stakes: readonly {
      readonly source: string;
      readonly name: string;
      readonly focus: string;
      readonly qty: number;
    }[];
  }[];
  readonly compulsions: {
    readonly clans: Readonly<Record<string, string>>;
    readonly names: readonly string[];
  };
  readonly chronicleTenets: Readonly<Record<string, { readonly title: string; readonly description: string }>>;
};

const PC_KEYS = ["fomorach", "rashid", "lordLucien", "aishe", "blackCaesar"] as const;
const PC_KEY_SET = new Set<string>(PC_KEYS);

const PC_SOURCE_META: Readonly<Record<(typeof PC_KEYS)[number], { label: string; color: string }>> = {
  fomorach: { label: "Fomórach", color: "Brown" },
  rashid: { label: "Rashid", color: "Orange" },
  lordLucien: { label: "Lord Lucien", color: "Red" },
  aishe: { label: "Aishe", color: "Pink" },
  blackCaesar: { label: "Black Caesar", color: "Purple" },
};

const COTERIE_ADVANTAGE_ARRAYS = [
  "coterieBackgrounds",
  "coterieMerits",
  "domainBackgrounds",
  "domainMerits",
  "havenBackgrounds",
  "havenMerits",
] as const;

const DOMAIN_RATING_STAKE_NAMES = {
  chasse: "Chasse",
  lien: "Lien",
  portillon: "Portillon",
  haven: "Haven",
} as const;

type ChronicleAdvantageRow = {
  name: string;
  focus: string;
  label: string;
  free: number;
  category: "backgrounds" | "merits";
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asString = (value: unknown): string => (typeof value === "string" ? value : "");
const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Sheet free dots only — Companion subtracts open-project stakes later. */
const sheetAdvantageFree = (row: Record<string, unknown>): number =>
  Math.max(0, Math.floor(asNumber(row.base) + asNumber(row.temp) - asNumber(row.disabled)));

const isListableAdvantage = (row: Record<string, unknown>): boolean =>
  row.blank !== true && typeof row.name === "string" && row.name !== "";

const advantageFromSheetRow = (
  row: Record<string, unknown>,
  category: "backgrounds" | "merits",
): ChronicleAdvantageRow | null => {
  if (!isListableAdvantage(row)) return null;
  const name = row.name as string;
  const focus = asString(row.focus);
  return {
    name,
    focus,
    label: focus ? `${name} (${focus})` : name,
    free: sheetAdvantageFree(row),
    category,
  };
};

const parseSheetAdvantageList = (
  value: unknown,
  category: "backgrounds" | "merits",
): ChronicleAdvantageRow[] =>
  asArray(value).flatMap((row) => {
    if (!isRecord(row)) return [];
    const entry = advantageFromSheetRow(row, category);
    return entry ? [entry] : [];
  });

const parseAdvantageCategory = (row: Record<string, unknown>): "backgrounds" | "merits" => {
  const raw = asString(row.category);
  if (raw === "merits" || raw === "backgrounds") return raw;
  const arrayKey = asString(row.arrayKey);
  if (arrayKey.includes("Merits")) return "merits";
  return "backgrounds";
};

const parseProjectsAdvantageFallback = (value: unknown): ChronicleAdvantageRow[] =>
  asArray(value).flatMap((row) => {
    if (!isRecord(row) || typeof row.name !== "string") return [];
    return [{
      name: row.name,
      focus: asString(row.focus),
      label: asString(row.label) || row.name,
      free: Math.floor(asNumber(row.free)),
      category: parseAdvantageCategory(row),
    }];
  });

const parseCoterieAdvantages = (coterieData: Record<string, unknown>): ChronicleAdvantageRow[] => {
  const out: ChronicleAdvantageRow[] = [];
  for (const arrayKey of COTERIE_ADVANTAGE_ARRAYS) {
    const category = arrayKey.includes("Merits") ? "merits" : "backgrounds";
    out.push(...parseSheetAdvantageList(coterieData[arrayKey], category));
  }
  for (const [ratingKey, stakeName] of Object.entries(DOMAIN_RATING_STAKE_NAMES)) {
    const rating = coterieData[ratingKey];
    if (!isRecord(rating) && typeof rating !== "number") continue;
    const free = isRecord(rating)
      ? sheetAdvantageFree(rating)
      : Math.max(0, Math.floor(asNumber(rating)));
    out.push({
      name: stakeName,
      focus: "",
      label: stakeName,
      free,
      category: "backgrounds",
    });
  }
  return out;
};

const parseDay = (value: unknown): ChroniclePresentDay | null =>
  isRecord(value)
  && typeof value.year === "number"
  && typeof value.month === "number"
  && typeof value.day === "number"
    ? { year: value.year, month: value.month, day: value.day }
    : null;

const parseDomainControl = (value: unknown): DomainControlClaim[] => {
  const out: DomainControlClaim[] = [];
  for (const row of asArray(value)) {
    if (!isRecord(row) || typeof row.district !== "string" || !row.district) continue;
    const tier = row.tier;
    if (tier !== "minor" && tier !== "major" && tier !== "full") continue;
    out.push({
      district: row.district,
      tier,
      isSuspended: row.isSuspended === true,
    });
  }
  return out;
};

const powerNames = (value: unknown): string[] =>
  asArray(value).flatMap((row) => {
    if (!isRecord(row)) return [];
    const name = asString(row.name);
    return name ? [name] : [];
  });

const parseDisciplines = (playerData: Record<string, unknown>) => {
  const stats = isRecord(playerData.stats) ? playerData.stats : {};
  const discs = isRecord(stats.disciplines) ? stats.disciplines : {};
  const out: {
    key: string;
    base: number;
    powers: string[];
    rituals: string[];
    ceremonies: string[];
  }[] = [];
  for (const [key, row] of Object.entries(discs)) {
    if (!isRecord(row)) continue;
    out.push({
      key,
      base: Math.floor(asNumber(row.base)),
      powers: powerNames(row.powers),
      rituals: powerNames(row.rituals),
      ceremonies: powerNames(row.ceremonies),
    });
  }
  return out;
};

const parseSkills = (seat: Record<string, unknown>, playerData: Record<string, unknown>): Record<string, number> => {
  const fromSeat = isRecord(seat.skills) ? seat.skills : null;
  const stats = isRecord(playerData.stats) ? playerData.stats : {};
  const fromStats = isRecord(stats.skills) ? stats.skills : null;
  const source = fromSeat ?? fromStats ?? {};
  const out: Record<string, number> = {};
  for (const [key, row] of Object.entries(source)) {
    if (typeof row === "number" && Number.isFinite(row)) {
      out[key] = row;
      continue;
    }
    if (isRecord(row)) {
      out[key] = Math.floor(asNumber(row.base) + asNumber(row.temp));
    }
  }
  return out;
};

const parseSpecialties = (
  seat: Record<string, unknown>,
  playerData: Record<string, unknown>,
): { skill: string; name: string; type?: string; decade?: number }[] => {
  const stats = isRecord(playerData.stats) ? playerData.stats : {};
  const fromSeat = asArray(seat.specialties);
  const fromStats = asArray(stats.specialties);
  const source = fromSeat.length > 0 ? fromSeat : fromStats;
  const out: { skill: string; name: string; type?: string; decade?: number }[] = [];
  for (const row of source) {
    if (!isRecord(row)) continue;
    const skill = asString(row.skill);
    const name = asString(row.name);
    if (!skill || !name) continue;
    const entry: { skill: string; name: string; type?: string; decade?: number } = { skill, name };
    if (typeof row.type === "string" && row.type) entry.type = row.type;
    if (typeof row.decade === "number" && Number.isFinite(row.decade)) entry.decade = row.decade;
    out.push(entry);
  }
  return out;
};

const beastDebilitation = (seat: Record<string, unknown>) =>
  asArray(seat.personalCards).flatMap((card) => {
    if (!isRecord(card)) return [];
    const displayType = asString(card.displayType);
    if (displayType !== "theBeast" && displayType !== "debilitation") return [];
    return [{
      id: asString(card.id),
      title: asString(card.title),
      displayType,
    }];
  });

const touchstones = (seat: Record<string, unknown>, charKey: string) =>
  asArray(seat.relationships).flatMap((row) => {
    if (!isRecord(row)) return [];
    const key = asString(row.key);
    const entry = isRecord(row.entry) ? row.entry : {};
    const pcLinks = isRecord(entry.pcLinks) ? entry.pcLinks : {};
    if (pcLinks[charKey] !== "touchstone") return [];
    return [{ key, name: asString(entry.headerLeft) || key }];
  });

const parsePcDomainControl = (seat: Record<string, unknown>, playerData: Record<string, unknown>) => {
  const claims = parseDomainControl(Array.isArray(seat.domainControl) ? seat.domainControl : playerData.domainControl);
  const reductions = new Map<string, number>();
  let suppressAll = false;
  for (const card of asArray(seat.personalCards)) {
    if (!isRecord(card) || !isRecord(card.domainControl)) continue;
    const { all, district } = card.domainControl;
    if (all === true) suppressAll = true;
    if (typeof district === "string") reductions.set(district, (reductions.get(district) ?? 0) + 1);
  }
  const tiers = ["minor", "major", "full"] as const;
  return claims.map((claim) => {
    if (claim.isSuspended) return claim;
    const tier = tiers[tiers.indexOf(claim.tier) - (reductions.get(claim.district) ?? 0)];
    return suppressAll || tier === undefined ? { ...claim, isSuspended: true } : { ...claim, tier };
  });
};

export type BuildChronicleInput = {
  readonly sessionCode: string;
  readonly source: "live" | "offline";
  readonly updatedAt?: string;
  readonly projects: unknown;
  readonly pcs: unknown;
  readonly compulsions: Compulsions | unknown;
  readonly worldPresentDay?: unknown;
  readonly worldSessionNum?: unknown;
};

/** Assemble a companion-ready chronicle document from Dashboard snapshot payloads. */
export function buildChronicleSnapshot(input: BuildChronicleInput): ChronicleSnapshot {
  const projectsRaw = isRecord(input.projects) ? input.projects : {};
  const pcsRaw = isRecord(input.pcs) ? input.pcs : {};
  const coterieData = isRecord(pcsRaw.coterieData) ? pcsRaw.coterieData : {};

  const presentDay = parseDay(projectsRaw.presentDay)
    ?? parseDay(input.worldPresentDay)
    ?? null;
  const sessionNum = [input.worldSessionNum, pcsRaw.sessionNum].find(
    (value): value is number => typeof value === "number" && Number.isSafeInteger(value),
  );

  let sources = asArray(projectsRaw.sources).flatMap((row) => {
    if (!isRecord(row) || typeof row.key !== "string") return [];
    return [{
      key: row.key,
      label: asString(row.label) || row.key,
      ...(typeof row.color === "string" ? { color: row.color } : {}),
    }];
  });

  const projectsAdvantages = isRecord(projectsRaw.advantages) ? projectsRaw.advantages : {};
  const advantages: Record<string, ChronicleAdvantageRow[]> = {};

  const projects = asArray(projectsRaw.projects).flatMap((row) => {
    if (!isRecord(row) || typeof row.id !== "string") return [];
    const derived = isRecord(row.derived) ? row.derived : {};
    return [{
      id: row.id,
      owner: asString(row.owner),
      goal: asString(row.goal),
      phase: asString(row.phase) || "setup",
      scope: typeof row.scope === "number" ? row.scope : null,
      increment: asString(row.increment),
      die: typeof derived.die === "number" ? derived.die : null,
      startDate: parseDay(row.startDate),
      endDate: parseDay(derived.endDate),
      stakes: asArray(row.stakeRows).flatMap((stake) => {
        if (!isRecord(stake) || typeof stake.source !== "string") return [];
        return [{
          source: stake.source,
          name: asString(stake.name),
          focus: asString(stake.focus),
          qty: Math.floor(asNumber(stake.qty)),
        }];
      }),
    }];
  });

  const pcs: Record<string, ChronicleSnapshot["pcs"][string]> = {};
  for (const seat of asArray(pcsRaw.seats)) {
    if (!isRecord(seat)) continue;
    const charKey = asString(seat.charKey);
    if (!PC_KEY_SET.has(charKey)) continue;
    const playerData = isRecord(seat.playerData) ? seat.playerData : {};
    const stats = isRecord(playerData.stats) ? playerData.stats : {};
    const fromSheet = [
      ...parseSheetAdvantageList(stats.backgrounds, "backgrounds"),
      ...parseSheetAdvantageList(stats.merits, "merits"),
    ];
    advantages[charKey] = fromSheet.length > 0
      ? fromSheet
      : parseProjectsAdvantageFallback(projectsAdvantages[charKey]);
    pcs[charKey] = {
      skills: parseSkills(seat, playerData),
      specialties: parseSpecialties(seat, playerData),
      clan: asString(seat.clan),
      convictions: asArray(seat.convictions).filter((line): line is string => typeof line === "string"),
      disciplines: parseDisciplines(playerData),
      beastDebilitation: beastDebilitation(seat),
      touchstones: touchstones(seat, charKey),
      domainControl: parsePcDomainControl(seat, playerData),
    };
  }

  // Keep projects-snapshot advantages for sources that had no PCS seat this push.
  for (const [key, list] of Object.entries(projectsAdvantages)) {
    if (advantages[key]?.length) continue;
    const fallback = parseProjectsAdvantageFallback(list);
    if (fallback.length) advantages[key] = fallback;
  }

  const coterieFromSheet = parseCoterieAdvantages(coterieData);
  advantages.coterie = coterieFromSheet.length > 0
    ? coterieFromSheet
    : (advantages.coterie ?? parseProjectsAdvantageFallback(projectsAdvantages.coterie));

  if (sources.length === 0) {
    sources = [
      ...PC_KEYS.map((key) => ({
        key,
        label: PC_SOURCE_META[key].label,
        color: PC_SOURCE_META[key].color,
      })),
      { key: "coterie", label: "Coterie" },
    ];
  }

  let compulsions: Compulsions;
  try {
    if (isRecord(input.compulsions) && isRecord(input.compulsions.cards) && isRecord(input.compulsions.names)) {
      compulsions = input.compulsions as Compulsions;
    } else {
      compulsions = parseCompulsions(input.compulsions);
    }
  } catch {
    compulsions = { cards: {}, names: {}, clans: {} };
  }

  const tenetSource = isRecord(pcsRaw.chronicleTenets)
    ? pcsRaw.chronicleTenets
    : isRecord(coterieData.chronicleTenets)
      ? coterieData.chronicleTenets
      : isRecord(projectsRaw.chronicleTenets)
        ? projectsRaw.chronicleTenets
        : {};

  const chronicleTenets: Record<string, { title: string; description: string }> = {};
  for (const [id, tenet] of Object.entries(tenetSource)) {
    if (!isRecord(tenet)) continue;
    chronicleTenets[id] = {
      title: asString(tenet.title),
      description: asString(tenet.description),
    };
  }

  return {
    schemaVersion: 1,
    sessionCode: input.sessionCode,
    ...(sessionNum !== undefined ? { sessionNum } : {}),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
    source: input.source,
    presentDay,
    sources,
    pcs,
    coterie: {
      domainControl: parseDomainControl(coterieData.domainControl),
    },
    advantages,
    projects,
    compulsions: {
      clans: { ...compulsions.clans },
      names: Object.values(compulsions.names).sort((a, b) => a.localeCompare(b)),
    },
    chronicleTenets,
  };
}

/** Deck picker helper — suspended claims are not eligible. */
export function eligibleDomainClaims(claims: readonly DomainControlClaim[] | undefined): DomainControlClaim[] {
  if (!claims) return [];
  return claims.filter((claim) => !claim.isSuspended);
}
