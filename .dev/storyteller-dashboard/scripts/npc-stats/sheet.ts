import type { CsvRows } from "../../src/shared/csv.ts";
import { parseNpcDifficulty, type NpcRollMetadata } from "../../src/shared/npcCustomRolls.ts";
import { normalizeNpcNotes, npcNotesFromSheetSections } from "../../src/shared/npcNotes.ts";
import {
  NPC_CLANS, NPC_KINDS, NPC_RANKS, NPC_TIERS, RANGES, usesRouse,
  type NpcAdvantage, type NpcAttack, type NpcPool, type NpcPower, type NpcPowerCategory,
  type NpcStatBlock, type NpcTier
} from "../../src/shared/npcStats.ts";

export type SheetRecord = Readonly<Record<string, string>>;
const cleanHeader = (value: string): string => value.replace(/\*/g, "").replace(/\s+/g, " ").trim();
export const blank = (value: string | undefined): boolean => {
  const text = (value ?? "").trim();
  return text === "" || text === "~" || /^n\/a$/i.test(text);
};

export const sheetRecords = (rows: CsvRows, tab: string): readonly SheetRecord[] => {
  const [header, ...body] = rows;
  if (!header) throw new Error(`${tab} is empty.`);
  const names = header.map(cleanHeader);
  const indexes = names.flatMap((name, index) => name !== "" && names.indexOf(name) === index ? [[name, index] as const] : []);
  return body.map((row) => Object.fromEntries(indexes.map(([name, index]) => [name, row[index]?.trim() ?? ""])));
};

export const stableId = (name: string, used: Set<string>): string => {
  for (let salt = 0; ; salt++) {
    let hash = 0x811c9dc5;
    for (const ch of `${name.toLowerCase()}#${salt}`) {
      hash ^= ch.codePointAt(0) ?? 0;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    const id = hash.toString(36);
    if (!used.has(id)) { used.add(id); return id; }
  }
};

const splitPipe = (value: string | undefined): string[] => blank(value) ? [] : value!.split("|").map((part) => part.trim()).filter(Boolean);
const metadata = (text: string | undefined, problems: string[]): NpcRollMetadata => {
  if (blank(text)) return {};
  const traits = text!.split("+").map((part) => part.trim());
  if (traits.length > 2 || traits.some((trait) => !trait)) problems.push(`traits "${text}" must contain one or two names separated by +`);
  return { traits: [traits[0] ?? "", traits[1] ?? ""] };
};
const GENERATIONS = [
  "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh",
  "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth"
] as const;
const optional = <K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> =>
  (value === undefined ? {} : { [key]: value }) as Partial<Record<K, V>>;

export const parseTier = (value: string): NpcTier | undefined => NPC_TIERS.find((tier) => tier === value.trim().toLowerCase());

type DisciplinePower = Omit<NpcPower, "pool">;
export type DisciplinePowerLookup = ReadonlyMap<string, DisciplinePower>;
const disciplinePowerKey = (discipline: string, name: string): string =>
  JSON.stringify([discipline, name].map(part => part.trim().replace(/[‘’]/g, "'").toLowerCase()));

export const disciplinePowerLookup = (rows: readonly SheetRecord[]): DisciplinePowerLookup => {
  const powers = new Map<string, DisciplinePower>();
  for (const row of rows) {
    const discipline = row.Discipline ?? "", name = row.Name ?? "";
    if (blank(discipline) || blank(name) || blank(row.Level)) continue;
    const level = Number(row.Level), rouse = Number(row["Rouse Checks"]);
    const difficulty = row["Difficulty Range"] ?? "";
    const traits: [string, string] = [blank(row["Trait Affinity 1"]) ? "" : (row["Trait Affinity 1"] ?? ""), blank(row["Trait Affinity 2"]) ? "" : (row["Trait Affinity 2"] ?? "")];
    const key = disciplinePowerKey(discipline, name);
    if (!discipline.trim() || !name.trim() || !/^\d+$/.test(row.Level ?? "") || level < RANGES.level[0] || level > RANGES.level[1] ||
        !/^\d+$/.test(row["Rouse Checks"] ?? "") || rouse < RANGES.rouse[0] || rouse > RANGES.rouse[1] ||
        !parseNpcDifficulty(difficulty)) {
      throw new Error(`EXPORT_DISCIPLINES: invalid power fields for ${discipline} / ${name}`);
    }
    if (powers.has(key)) throw new Error(`EXPORT_DISCIPLINES: duplicate power ${discipline} / ${name}`);
    powers.set(key, { level, name, rouse, difficulty, ...(traits.some(Boolean) ? { traits } : {}) });
  }
  return powers;
};

// Catalogue names can contain parentheses. Explicit difficulty lists can contain commas.
const splitNamedPowers = (text: string): string[] => {
  const powers: string[] = [];
  let start = 0, depth = 0;
  for (let index = 0; index <= text.length; index++) {
    const char = text[index];
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (index < text.length && (char !== "," || depth !== 0)) continue;
    const value = text.slice(start, index).trim();
    const prior = powers.at(-1);
    if (/^\d+$/.test(value) && prior && /^\d+(?:-\d+)?:.*_\d+(?:,\d+)*$/.test(prior)) {
      powers[powers.length - 1] = `${prior},${value}`;
    } else {
      powers.push(value);
    }
    start = index + 1;
  }
  return powers;
};

export const parseStatRecord = (row: SheetRecord, key: string, named: boolean, catalogue?: DisciplinePowerLookup, warnings?: string[]): NpcStatBlock => {
  const problems: string[] = [];
  const readInt = (header: string, range: readonly [number, number]): number | undefined => {
    const raw = row[header];
    if (blank(raw)) return undefined;
    const value = Number(raw);
    if (!/^\d+$/.test(raw!) || !Number.isInteger(value) || value < range[0] || value > range[1]) {
      problems.push(`${header} "${raw}" is not a whole number from ${range[0]} to ${range[1]}`);
      return undefined;
    }
    return value;
  };
  const kind = NPC_KINDS.find((candidate) => candidate === (row.Kind ?? "").toLowerCase());
  if (!kind) throw new Error(`${key}: unknown Kind "${row.Kind ?? ""}"`);
  const vampire = kind === "vampire";
  let generation: number | undefined;
  if (named && vampire && !blank(row.Generation)) {
    const normalized = row.Generation!.toLowerCase().replace(/\s+generation$/, "");
    const at = GENERATIONS.indexOf(normalized as (typeof GENERATIONS)[number]);
    generation = at >= 0 ? at + 1 : undefined;
    if (!generation) problems.push(`Generation "${row.Generation}" is not First through Seventeenth`);
  }
  const clan = named && vampire && !blank(row.Clan)
    ? NPC_CLANS.find((candidate) => candidate.toLowerCase() === row.Clan!.toLowerCase()) : undefined;
  if (named && vampire && !blank(row.Clan) && !clan) problems.push(`Clan "${row.Clan}" is not supported`);
  const rank = vampire && !blank(row.Rank)
    ? NPC_RANKS.find((candidate) => candidate.toLowerCase() === row.Rank!.toLowerCase()) : undefined;
  if (vampire && !blank(row.Rank) && !rank) problems.push(`Rank "${row.Rank}" is not supported`);

  let difficultyStrong: number | undefined;
  let difficultyWeak: number | undefined;
  if (!blank(row.Difficulty)) {
    const match = /^(\d+)\s*\/\s*(\d+)$/.exec(row.Difficulty!);
    if (!match || Number(match[1]) > RANGES.difficulty[1] || Number(match[2]) > RANGES.difficulty[1]) {
      problems.push(`Difficulty "${row.Difficulty}" is not <exceptional>/<general>`);
    } else { difficultyStrong = Number(match[1]); difficultyWeak = Number(match[2]); }
  }

  const physical = readInt("Phy", RANGES.dice);
  const social = readInt("Soc", RANGES.dice);
  const mental = readInt("Men", RANGES.dice);
  const supernatural = readInt("Pow", RANGES.dice);
  const ids = new Set<string>();
  const exceptional: NpcPool[] = [];
  for (const entry of splitPipe(row["Exceptional Pools"])) {
    const [namePart = "", traitsPart, ...extra] = entry.split(":");
    const name = namePart.trim();
    if (!name || extra.length > 0) { problems.push(`Exceptional pool "${entry}" has invalid notation`); continue; }
    if (difficultyStrong === undefined) { problems.push(`Exceptional pool "${name}" needs an exceptional Difficulty`); continue; }
    exceptional.push({ id: stableId(name, ids), name, dice: difficultyStrong * 2, ...metadata(traitsPart, problems) });
  }

  const standard: Readonly<Record<string, string>> = { phy: "physical", soc: "social", men: "mental", pow: "supernatural" };
  const poolRef = (raw: string): string | undefined => {
    const value = raw.trim().toLowerCase();
    const builtIn = standard[value];
    if (builtIn) return builtIn;
    const found = exceptional.find((pool) => pool.name.toLowerCase() === value);
    return found ? `ex:${found.id}` : undefined;
  };
  const pendingAttacks: { attack: NpcAttack; token: string; entry: string }[] = [];
  for (const entry of splitPipe(row.Attacks)) {
    const match = /^(.+?)=(.+?)([+-](?:\d+|[^+:=]+?))(?::(.+))?$/.exec(entry);
    if (!match) { problems.push(`Attack "${entry}" is not <name>=<pool>+<bonus or pool>[:traits]`); continue; }
    const pool = poolRef(match[2]!);
    if (!pool) { problems.push(`Attack "${entry}" refers to unknown pool "${match[2]!.trim()}"`); continue; }
    const name = match[1]!.trim();
    pendingAttacks.push({ attack: { id: stableId(name, ids), name, pool, bonus: 0, ...metadata(match[4], problems) }, token: match[3]!, entry });
  }
  const attacks: NpcAttack[] = pendingAttacks.map((pending) => pending.attack);

  const powerRef = (raw: string): string | undefined => {
    const direct = poolRef(raw);
    if (direct) return direct;
    const attack = attacks.find((candidate) => candidate.name.toLowerCase() === raw.trim().toLowerCase());
    return attack ? `atk:${attack.id}` : undefined;
  };
  const powers: NpcPowerCategory[] = [];
  for (const group of splitPipe(row.Powers)) {
    const match = /^(.+?)\s+(\d+)\s*\(([\s\S]*)\)$/.exec(group);
    if (!match) { problems.push(`Powers group "${group}" is not <category> <rating> (<powers>)`); continue; }
    const dots = Number(match[2]);
    if (dots < RANGES.dots[0] || dots > RANGES.dots[1]) { problems.push(`Powers group "${group}" has an invalid rating`); continue; }
    const entries: NpcPower[] = [];
    const category = match[1]!.trim();
    const list = named ? splitNamedPowers(match[3]!) : match[3]!.split(/,(?=\s*\d+(?:-\d+)?:)/).map(value => value.trim());
    for (const raw of list) {
      if (named && !/^\d+(?:-\d+)?:/.test(raw)) {
        const definition = catalogue?.get(disciplinePowerKey(category, raw));
        if (!definition) { problems.push(`Unknown catalogue power "${category} / ${raw}"`); continue; }
        const names = [category, definition.name, ...(definition.traits ?? [])];
        const pool = names.map(name => exceptional.find(candidate => candidate.name === name)).find(Boolean);
        entries.push({ ...definition, rouse: usesRouse(kind) ? definition.rouse : 0, pool: pool ? `ex:${pool.id}` : "supernatural" });
        continue;
      }
      const power = /^(\d+)(?:-(\d+))?:([^=_:]+?)(?:=([^_:]+))?(?::([^_]+))?(?:_(.+))?$/.exec(raw);
      if (!power) { problems.push(`Power "${raw}" has invalid notation`); continue; }
      const level = Number(power[1]);
      const rouse = power[2] === undefined ? 0 : Number(power[2]);
      if (level < RANGES.level[0] || level > RANGES.level[1] || rouse > RANGES.rouse[1]) {
        problems.push(`Power "${raw}" has an invalid level or Rouse cost`); continue;
      }
      if (usesRouse(kind) && power[2] === undefined) problems.push(`Power "${raw}" must include its Rouse cost`);
      const pool = blank(power[4]) ? "" : powerRef(power[4]!);
      if (pool === undefined) { problems.push(`Power "${raw}" refers to unknown pool "${power[4]}"`); continue; }
      const difficulty = power[6]?.trim();
      if (difficulty && parseNpcDifficulty(difficulty) === null) { problems.push(`Power "${raw}" has invalid Difficulty "${difficulty}"`); continue; }
      entries.push({ level, rouse: usesRouse(kind) ? rouse : 0, name: power[3]!.trim(), pool,
        ...metadata(power[5], problems), ...(difficulty ? { difficulty } : {}) });
    }
    powers.push({ name: category, dots, powers: entries });
  }

  const standardRating: Readonly<Record<string, number | undefined>> = {
    phy: physical, soc: social, men: mental, pow: supernatural,
    physical, social, mental, supernatural
  };
  const resolveAttackBonus = (token: string): number | undefined => {
    if (/^[+-]\d+$/.test(token)) return Number(token);
    const sign = token.startsWith("-") ? -1 : 1;
    const ref = token.slice(1).trim();
    const category = powers.find((entry) => entry.name.toLowerCase() === ref.toLowerCase());
    if (category?.dots !== undefined) return sign * category.dots;
    const standard = standardRating[ref.toLowerCase()];
    if (standard !== undefined) return sign * standard;
    const pool = exceptional.find((entry) => entry.name.toLowerCase() === ref.toLowerCase());
    if (pool) return sign * pool.dice;
    return undefined;
  };
  for (let index = 0; index < pendingAttacks.length; index++) {
    const pending = pendingAttacks[index]!;
    const bonus = resolveAttackBonus(pending.token);
    if (bonus === undefined) {
      warnings?.push(`${key}: Attack "${pending.attack.name}" uses ${pending.token.slice(1).trim()}, but that pool or Discipline is missing; bonus treated as 0`);
      continue;
    }
    if (bonus < RANGES.bonus[0] || bonus > RANGES.bonus[1]) {
      problems.push(`Attack "${pending.entry}" has an invalid bonus`);
      continue;
    }
    attacks[index] = { ...pending.attack, bonus };
  }

  const advantages: NpcAdvantage[] = named ? splitPipe(row.Advantages).map((name) => ({ id: stableId(name, ids), name })) : [];
  const notes = npcNotesFromSheetSections([
    { label: "Ancilla Powers", entries: splitPipe(row["Ancilla Power(s)"]) },
    { label: "Elder Powers", entries: splitPipe(row["Elder Power(s)"]) },
    { label: "Methuselah Powers", entries: splitPipe(row["Methuselah Power(s)"]) },
    { label: "Special Abilities", entries: splitPipe(row["Special Abilities"]) }
  ]);
  const roleplayNotes = blank(row["RP Notes"]) ? undefined : normalizeNpcNotes(row["RP Notes"]!);
  const block: NpcStatBlock = {
    kind,
    ...optional("generation", generation), ...optional("clan", clan), ...optional("rank", rank),
    ...optional("bloodPotency", vampire ? readInt("Blood Potency", RANGES.bloodPotency) : undefined),
    ...optional("humanity", vampire ? readInt("Humanity", RANGES.humanity) : undefined),
    ...optional("difficultyStrong", difficultyStrong), ...optional("difficultyWeak", difficultyWeak),
    ...optional("health", readInt("Health", RANGES.tracker)), ...optional("willpower", readInt("Willpower", RANGES.tracker)),
    ...optional("physical", physical), ...optional("social", social),
    ...optional("mental", mental), ...optional("supernatural", supernatural),
    exceptional, attacks, powers, advantages,
    ...optional("notes", notes || undefined),
    ...optional("roleplayNotes", roleplayNotes)
  };
  if (problems.length > 0) throw new Error(`${key}: ${problems.join("; ")}`);
  return block;
};
