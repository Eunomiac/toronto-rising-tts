/**
 * Companion chronicle snapshot (Merger R18 / U7a).
 * Dashboard POSTs with x-host-secret; the phone only GETs this store.
 */

export const CHRONICLE_CHAR_KEYS = [
  'fomorach',
  'rashid',
  'lordLucien',
  'aishe',
  'blackCaesar',
] as const;

export type ChronicleCharKey = (typeof CHRONICLE_CHAR_KEYS)[number];

export const CHRONICLE_SOURCE_KEYS = [...CHRONICLE_CHAR_KEYS, 'coterie'] as const;
export type ChronicleSourceKey = (typeof CHRONICLE_SOURCE_KEYS)[number];

export type DomainControlTier = 'minor' | 'major' | 'full';

export type DomainControlClaim = {
  readonly district: string;
  readonly tier: DomainControlTier;
  readonly isSuspended: boolean;
};

export type ChroniclePresentDay = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
};

export type ChronicleSource = {
  readonly key: ChronicleSourceKey | string;
  readonly label: string;
  readonly color?: string;
};

export type ChronicleAdvantage = {
  readonly name: string;
  readonly focus: string;
  readonly label: string;
  readonly free: number;
  /** Background vs Merit — from sheet list membership. Optional for older pushes. */
  readonly category?: "backgrounds" | "merits";
};

export type ChronicleSpecialty = {
  readonly skill: string;
  readonly name: string;
  readonly type?: string;
  readonly decade?: number;
};

export type ChronicleDiscipline = {
  readonly key: string;
  readonly base: number;
  readonly powers: readonly string[];
  readonly rituals: readonly string[];
  readonly ceremonies: readonly string[];
};

export type ChroniclePcSlice = {
  readonly skills: Readonly<Record<string, number>>;
  readonly specialties?: readonly ChronicleSpecialty[];
  readonly clan: string;
  readonly convictions: readonly string[];
  readonly disciplines: readonly ChronicleDiscipline[];
  readonly beastDebilitation: readonly { readonly id: string; readonly title: string; readonly displayType: string }[];
  readonly touchstones: readonly { readonly key: string; readonly name: string }[];
  readonly domainControl: readonly DomainControlClaim[];
};

export type ChronicleProjectStakesSummary = {
  readonly source: string;
  readonly name: string;
  readonly focus: string;
  readonly qty: number;
};

export type ChronicleProject = {
  readonly id: string;
  readonly owner: string;
  readonly goal: string;
  readonly phase: string;
  readonly scope: number | null;
  readonly increment: string;
  readonly die: number | null;
  readonly startDate: ChroniclePresentDay | null;
  readonly endDate: ChroniclePresentDay | null;
  readonly stakes: readonly ChronicleProjectStakesSummary[];
};

export type ChronicleCompulsions = {
  readonly clans: Readonly<Record<string, string>>;
  readonly names: readonly string[];
};

export type ChronicleTenet = {
  readonly title: string;
  readonly description: string;
};

export type ChronicleSnapshot = {
  readonly schemaVersion: 1;
  readonly sessionCode: string;
  readonly sessionNum?: number;
  readonly updatedAt: string;
  readonly source: 'live' | 'offline';
  readonly presentDay: ChroniclePresentDay | null;
  readonly sources: readonly ChronicleSource[];
  readonly pcs: Readonly<Record<string, ChroniclePcSlice>>;
  readonly coterie: {
    readonly domainControl: readonly DomainControlClaim[];
  };
  readonly advantages: Readonly<Record<string, readonly ChronicleAdvantage[]>>;
  readonly projects: readonly ChronicleProject[];
  readonly compulsions: ChronicleCompulsions;
  readonly chronicleTenets: Readonly<Record<string, ChronicleTenet>>;
};

const CHAR_KEY_SET = new Set<string>(CHRONICLE_CHAR_KEYS);
const TIERS = new Set(['minor', 'major', 'full']);
const TOP_KEYS = [
  'advantages',
  'chronicleTenets',
  'compulsions',
  'coterie',
  'pcs',
  'presentDay',
  'projects',
  'schemaVersion',
  'sessionCode',
  'source',
  'sources',
  'updatedAt',
].sort();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function expectKeys(where: string, value: Record<string, unknown>, allowed: readonly string[]): string | null {
  const got = Object.keys(value).sort().join(',');
  const want = [...allowed].sort().join(',');
  if (got !== want) return `${where}: unexpected fields (got ${got || '(none)'})`;
  return null;
}

function validatePresentDay(value: unknown, where: string): string | null {
  if (value === null) return null;
  if (!isRecord(value)) return `${where} must be an object or null`;
  const err = expectKeys(where, value, ['day', 'month', 'year']);
  if (err) return err;
  for (const key of ['year', 'month', 'day'] as const) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      return `${where}.${key} must be a number`;
    }
  }
  return null;
}

function validateDomainControl(value: unknown, where: string): string | null {
  if (!Array.isArray(value)) return `${where} must be an array`;
  for (let i = 0; i < value.length; i++) {
    const row = value[i];
    const path = `${where}[${i}]`;
    if (!isRecord(row)) return `${path} must be an object`;
    const err = expectKeys(path, row, ['district', 'isSuspended', 'tier']);
    if (err) return err;
    if (typeof row.district !== 'string' || !row.district) return `${path}.district is required`;
    if (!TIERS.has(String(row.tier))) return `${path}.tier must be minor|major|full`;
    if (typeof row.isSuspended !== 'boolean') return `${path}.isSuspended must be a boolean`;
  }
  return null;
}

function validatePcSlice(value: unknown, where: string): string | null {
  if (!isRecord(value)) return `${where} must be an object`;
  const baseKeys = [
    'beastDebilitation',
    'clan',
    'convictions',
    'disciplines',
    'domainControl',
    'skills',
    'touchstones',
  ] as const;
  const withSpecs = [...baseKeys, 'specialties'] as const;
  const err =
    expectKeys(where, value, withSpecs) === null
      ? null
      : expectKeys(where, value, baseKeys);
  if (err) return err;
  if (typeof value.clan !== 'string') return `${where}.clan must be a string`;
  if (!isRecord(value.skills)) return `${where}.skills must be an object`;
  for (const [skill, dots] of Object.entries(value.skills)) {
    if (typeof dots !== 'number' || !Number.isFinite(dots)) {
      return `${where}.skills.${skill} must be a number`;
    }
  }
  if (value.specialties !== undefined) {
    if (!Array.isArray(value.specialties)) return `${where}.specialties must be an array`;
    for (let i = 0; i < value.specialties.length; i++) {
      const row = value.specialties[i];
      const path = `${where}.specialties[${i}]`;
      if (!isRecord(row)) return `${path} must be an object`;
      if (typeof row.skill !== 'string' || !row.skill) return `${path}.skill is required`;
      if (typeof row.name !== 'string' || !row.name) return `${path}.name is required`;
      if (row.type !== undefined && typeof row.type !== 'string') return `${path}.type must be a string`;
      if (row.decade !== undefined && (typeof row.decade !== 'number' || !Number.isFinite(row.decade))) {
        return `${path}.decade must be a number`;
      }
    }
  }
  if (!Array.isArray(value.convictions)) return `${where}.convictions must be an array`;
  for (const line of value.convictions) {
    if (typeof line !== 'string') return `${where}.convictions entries must be strings`;
  }
  if (!Array.isArray(value.disciplines)) return `${where}.disciplines must be an array`;
  for (let i = 0; i < value.disciplines.length; i++) {
    const row = value.disciplines[i];
    const path = `${where}.disciplines[${i}]`;
    if (!isRecord(row)) return `${path} must be an object`;
    const dErr = expectKeys(path, row, ['base', 'ceremonies', 'key', 'powers', 'rituals']);
    if (dErr) return dErr;
    if (typeof row.key !== 'string' || !row.key) return `${path}.key is required`;
    if (typeof row.base !== 'number') return `${path}.base must be a number`;
    for (const listKey of ['powers', 'rituals', 'ceremonies'] as const) {
      if (!Array.isArray(row[listKey])) return `${path}.${listKey} must be an array`;
      for (const name of row[listKey] as unknown[]) {
        if (typeof name !== 'string') return `${path}.${listKey} entries must be strings`;
      }
    }
  }
  if (!Array.isArray(value.beastDebilitation)) return `${where}.beastDebilitation must be an array`;
  for (let i = 0; i < value.beastDebilitation.length; i++) {
    const row = value.beastDebilitation[i];
    const path = `${where}.beastDebilitation[${i}]`;
    if (!isRecord(row)) return `${path} must be an object`;
    const bErr = expectKeys(path, row, ['displayType', 'id', 'title']);
    if (bErr) return bErr;
    if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.displayType !== 'string') {
      return `${path} fields must be strings`;
    }
  }
  if (!Array.isArray(value.touchstones)) return `${where}.touchstones must be an array`;
  for (let i = 0; i < value.touchstones.length; i++) {
    const row = value.touchstones[i];
    const path = `${where}.touchstones[${i}]`;
    if (!isRecord(row)) return `${path} must be an object`;
    const tErr = expectKeys(path, row, ['key', 'name']);
    if (tErr) return tErr;
    if (typeof row.key !== 'string' || typeof row.name !== 'string') return `${path} fields must be strings`;
  }
  return validateDomainControl(value.domainControl, `${where}.domainControl`);
}

/** Returns an error string, or null when the body is a valid ChronicleSnapshot for the URL session. */
export function validateChronicleSnapshot(body: unknown, sessionCode: string): string | null {
  if (!isRecord(body)) return 'Body must be an object';
  const topErr = expectKeys('snapshot', body, Object.hasOwn(body, 'sessionNum') ? [...TOP_KEYS, 'sessionNum'] : TOP_KEYS);
  if (topErr) return topErr;
  if (body.sessionNum !== undefined && !Number.isSafeInteger(body.sessionNum)) return 'sessionNum must be an integer';
  if (body.schemaVersion !== 1) return 'schemaVersion must be 1';
  if (body.sessionCode !== sessionCode) return 'sessionCode mismatch';
  if (typeof body.updatedAt !== 'string' || !body.updatedAt) return 'updatedAt is required';
  if (body.source !== 'live' && body.source !== 'offline') return 'source must be live|offline';
  const dayErr = validatePresentDay(body.presentDay, 'presentDay');
  if (dayErr) return dayErr;
  if (!Array.isArray(body.sources)) return 'sources must be an array';
  for (let i = 0; i < body.sources.length; i++) {
    const row = body.sources[i];
    const path = `sources[${i}]`;
    if (!isRecord(row)) return `${path} must be an object`;
    const keys = Object.keys(row).sort();
    if (keys.join(',') !== 'key,label' && keys.join(',') !== 'color,key,label') {
      return `${path}: unexpected fields`;
    }
    if (typeof row.key !== 'string' || !row.key) return `${path}.key is required`;
    if (typeof row.label !== 'string') return `${path}.label must be a string`;
    if (row.color !== undefined && typeof row.color !== 'string') return `${path}.color must be a string`;
  }
  if (!isRecord(body.pcs)) return 'pcs must be an object';
  for (const [charKey, slice] of Object.entries(body.pcs)) {
    if (!CHAR_KEY_SET.has(charKey)) return `Unsupported pcs key ${charKey}`;
    const pcErr = validatePcSlice(slice, `pcs.${charKey}`);
    if (pcErr) return pcErr;
  }
  if (!isRecord(body.coterie)) return 'coterie must be an object';
  const cotErr = expectKeys('coterie', body.coterie, ['domainControl']);
  if (cotErr) return cotErr;
  const cotDomainErr = validateDomainControl(body.coterie.domainControl, 'coterie.domainControl');
  if (cotDomainErr) return cotDomainErr;
  if (!isRecord(body.advantages)) return 'advantages must be an object';
  for (const [sourceKey, rows] of Object.entries(body.advantages)) {
    if (!Array.isArray(rows)) return `advantages.${sourceKey} must be an array`;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const path = `advantages.${sourceKey}[${i}]`;
      if (!isRecord(row)) return `${path} must be an object`;
      const aErr =
        expectKeys(path, row, ['category', 'focus', 'free', 'label', 'name']) === null
          ? null
          : expectKeys(path, row, ['focus', 'free', 'label', 'name']);
      if (aErr) return aErr;
      if (typeof row.name !== 'string' || typeof row.focus !== 'string' || typeof row.label !== 'string') {
        return `${path} name/focus/label must be strings`;
      }
      if (typeof row.free !== 'number' || !Number.isFinite(row.free)) return `${path}.free must be a number`;
      if (
        row.category !== undefined
        && row.category !== 'backgrounds'
        && row.category !== 'merits'
      ) {
        return `${path}.category must be backgrounds|merits`;
      }
    }
  }
  if (!Array.isArray(body.projects)) return 'projects must be an array';
  for (let i = 0; i < body.projects.length; i++) {
    const row = body.projects[i];
    const path = `projects[${i}]`;
    if (!isRecord(row)) return `${path} must be an object`;
    const pErr = expectKeys(path, row, [
      'die',
      'endDate',
      'goal',
      'id',
      'increment',
      'owner',
      'phase',
      'scope',
      'stakes',
      'startDate',
    ]);
    if (pErr) return pErr;
    for (const key of ['id', 'owner', 'goal', 'phase', 'increment'] as const) {
      if (typeof row[key] !== 'string') return `${path}.${key} must be a string`;
    }
    if (row.scope !== null && typeof row.scope !== 'number') return `${path}.scope must be a number or null`;
    if (row.die !== null && typeof row.die !== 'number') return `${path}.die must be a number or null`;
    const startErr = validatePresentDay(row.startDate, `${path}.startDate`);
    if (startErr) return startErr;
    const endErr = validatePresentDay(row.endDate, `${path}.endDate`);
    if (endErr) return endErr;
    if (!Array.isArray(row.stakes)) return `${path}.stakes must be an array`;
    for (let j = 0; j < row.stakes.length; j++) {
      const stake = row.stakes[j];
      const sPath = `${path}.stakes[${j}]`;
      if (!isRecord(stake)) return `${sPath} must be an object`;
      const sErr = expectKeys(sPath, stake, ['focus', 'name', 'qty', 'source']);
      if (sErr) return sErr;
      if (typeof stake.source !== 'string' || typeof stake.name !== 'string' || typeof stake.focus !== 'string') {
        return `${sPath} source/name/focus must be strings`;
      }
      if (typeof stake.qty !== 'number') return `${sPath}.qty must be a number`;
    }
  }
  if (!isRecord(body.compulsions)) return 'compulsions must be an object';
  const cErr = expectKeys('compulsions', body.compulsions, ['clans', 'names']);
  if (cErr) return cErr;
  if (!isRecord(body.compulsions.clans)) return 'compulsions.clans must be an object';
  for (const [clan, name] of Object.entries(body.compulsions.clans)) {
    if (typeof name !== 'string') return `compulsions.clans.${clan} must be a string`;
  }
  if (!Array.isArray(body.compulsions.names)) return 'compulsions.names must be an array';
  for (const name of body.compulsions.names) {
    if (typeof name !== 'string') return 'compulsions.names entries must be strings';
  }
  if (!isRecord(body.chronicleTenets)) return 'chronicleTenets must be an object';
  for (const [id, tenet] of Object.entries(body.chronicleTenets)) {
    const path = `chronicleTenets.${id}`;
    if (!isRecord(tenet)) return `${path} must be an object`;
    const tErr = expectKeys(path, tenet, ['description', 'title']);
    if (tErr) return tErr;
    if (typeof tenet.title !== 'string' || typeof tenet.description !== 'string') {
      return `${path} title/description must be strings`;
    }
  }
  return null;
}

/** Domain claims eligible for Deck pickers (suspended claims excluded). */
export function eligibleDomainClaims(
  claims: readonly DomainControlClaim[] | undefined,
): DomainControlClaim[] {
  if (!claims) return [];
  return claims.filter((claim) => !claim.isSuspended);
}

/** Blank client view when GET returns 404 / empty store (R18). */
export function emptyChronicleView(): {
  presentDay: null;
  sources: [];
  pcs: Record<string, never>;
  coterie: { domainControl: [] };
  advantages: Record<string, never>;
  projects: [];
  compulsions: { clans: Record<string, never>; names: [] };
  chronicleTenets: Record<string, never>;
} {
  return {
    presentDay: null,
    sources: [],
    pcs: {},
    coterie: { domainControl: [] },
    advantages: {},
    projects: [],
    compulsions: { clans: {}, names: [] },
    chronicleTenets: {},
  };
}

export async function fetchChronicleSnapshot(
  sessionCode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ChronicleSnapshot | null> {
  const response = await fetchImpl(`/api/session/${encodeURIComponent(sessionCode)}/chronicle`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not load chronicle snapshot (${response.status})`);
  return response.json() as Promise<ChronicleSnapshot>;
}

/** Storyteller / host: set the chronicle session number used by Deck Queued Effects naming. */
export async function patchChronicleSessionNum(
  sessionCode: string,
  sessionNum: number,
  token: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ChronicleSnapshot> {
  const qs = new URLSearchParams({ role: "storyteller", token: token.trim() || "storyteller" });
  const response = await fetchImpl(
    `/api/session/${encodeURIComponent(sessionCode)}/chronicle?${qs}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-project-token": token.trim() || "storyteller",
        "x-project-role": "storyteller",
      },
      body: JSON.stringify({ sessionNum }),
    },
  );
  const body = await response.json().catch(() => ({})) as ChronicleSnapshot & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not update session number (${response.status})`);
  }
  return body;
}
