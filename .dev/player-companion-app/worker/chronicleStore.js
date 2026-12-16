/**
 * Companion chronicle snapshot KV store (Merger U7a).
 * Auth for POST is HOST_SECRET via x-host-secret (caller checks). GET is public.
 * Field rules match src/chronicleSnapshot.ts (specialties and advantage category included).
 */

const memoryStore = new Map();

const CHAR_KEYS = new Set(['fomorach', 'rashid', 'lordLucien', 'aishe', 'blackCaesar']);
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

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectKeys(where, value, allowed) {
  const got = Object.keys(value).sort().join(',');
  const want = [...allowed].sort().join(',');
  if (got !== want) return `${where}: unexpected fields`;
  return null;
}

function validatePresentDay(value, where) {
  if (value === null) return null;
  if (!isRecord(value)) return `${where} must be an object or null`;
  const err = expectKeys(where, value, ['day', 'month', 'year']);
  if (err) return err;
  for (const key of ['year', 'month', 'day']) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      return `${where}.${key} must be a number`;
    }
  }
  return null;
}

function validateDomainControl(value, where) {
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

function validatePcSlice(value, where) {
  if (!isRecord(value)) return `${where} must be an object`;
  const baseKeys = [
    'beastDebilitation',
    'clan',
    'convictions',
    'disciplines',
    'domainControl',
    'skills',
    'touchstones',
  ];
  const err = expectKeys(where, value, [...baseKeys, 'specialties']) === null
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
    for (const listKey of ['powers', 'rituals', 'ceremonies']) {
      if (!Array.isArray(row[listKey])) return `${path}.${listKey} must be an array`;
      for (const name of row[listKey]) {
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

export function validateChronicleSnapshot(body, sessionCode) {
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
    const keys = Object.keys(row).sort().join(',');
    if (keys !== 'key,label' && keys !== 'color,key,label') return `${path}: unexpected fields`;
    if (typeof row.key !== 'string' || !row.key) return `${path}.key is required`;
    if (typeof row.label !== 'string') return `${path}.label must be a string`;
    if (row.color !== undefined && typeof row.color !== 'string') return `${path}.color must be a string`;
  }
  if (!isRecord(body.pcs)) return 'pcs must be an object';
  for (const [charKey, slice] of Object.entries(body.pcs)) {
    if (!CHAR_KEYS.has(charKey)) return `Unsupported pcs key ${charKey}`;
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
      const aErr = expectKeys(path, row, ['category', 'focus', 'free', 'label', 'name']) === null
        ? null
        : expectKeys(path, row, ['focus', 'free', 'label', 'name']);
      if (aErr) return aErr;
      if (typeof row.name !== 'string' || typeof row.focus !== 'string' || typeof row.label !== 'string') {
        return `${path} name/focus/label must be strings`;
      }
      if (typeof row.free !== 'number' || !Number.isFinite(row.free)) return `${path}.free must be a number`;
      if (row.category !== undefined && row.category !== 'backgrounds' && row.category !== 'merits') {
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
      'die', 'endDate', 'goal', 'id', 'increment', 'owner', 'phase', 'scope', 'stakes', 'startDate',
    ]);
    if (pErr) return pErr;
    for (const key of ['id', 'owner', 'goal', 'phase', 'increment']) {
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

export async function readChronicle(environment, sessionCode) {
  const key = `chronicle:${sessionCode}`;
  if (environment.SESSION_PINS) {
    const raw = await environment.SESSION_PINS.get(key, { type: 'json' });
    return raw ?? null;
  }
  return memoryStore.get(key) ?? null;
}

export async function writeChronicle(environment, sessionCode, snapshot) {
  const key = `chronicle:${sessionCode}`;
  if (environment.SESSION_PINS) {
    await environment.SESSION_PINS.put(key, JSON.stringify(snapshot));
    return;
  }
  memoryStore.set(key, snapshot);
}

function json(status, body) {
  return Response.json(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers':
        'Authorization, Content-Type, x-host-secret, x-project-token, x-project-role',
    },
  });
}

/**
 * Claim-based Storyteller check for the session-number PATCH (same trust as opening
 * /projects?user=storyteller). Project ST tokens often differ from the URL token, so a
 * token match would be too strict. Shared by the Worker and the Vite dev stand-in.
 * @param {Request} request
 */
export function isStorytellerClaim(request) {
  const url = new URL(request.url);
  const role = url.searchParams.get('role') || request.headers.get('x-project-role') || '';
  return !role || role === 'storyteller';
}

/**
 * @param {Request} request
 * @param {object} environment
 * @param {{ hostOk: (request: Request) => boolean }} auth
 */
export async function handleChronicleRequest(request, environment, auth) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/session\/([^/]+)\/chronicle$/);
  if (!match) return null;
  const sessionCode = decodeURIComponent(match[1] ?? '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(sessionCode)) {
    return json(400, { error: 'Invalid session code' });
  }
  if (request.method === 'OPTIONS') return json(204, null);
  if (request.method === 'GET') {
    const snapshot = await readChronicle(environment, sessionCode);
    if (!snapshot) return json(404, { error: 'No chronicle snapshot for this session' });
    return json(200, snapshot);
  }
  if (request.method === 'POST') {
    if (!auth.hostOk(request)) return json(401, { error: 'Unauthorized' });
    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: 'Invalid JSON' });
    }
    const error = validateChronicleSnapshot(body, sessionCode);
    if (error) return json(400, { error });
    await writeChronicle(environment, sessionCode, body);
    return json(200, { ok: true });
  }
  if (request.method === 'PATCH') {
    const storytellerOk = typeof auth.storytellerOk === 'function'
      ? await auth.storytellerOk(request)
      : false;
    if (!auth.hostOk(request) && !storytellerOk) return json(401, { error: 'Unauthorized' });
    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: 'Invalid JSON' });
    }
    if (!isRecord(body) || body.sessionNum === undefined) {
      return json(400, { error: 'sessionNum is required' });
    }
    if (!Number.isSafeInteger(body.sessionNum)) {
      return json(400, { error: 'sessionNum must be an integer' });
    }
    const existing = await readChronicle(environment, sessionCode);
    if (!existing || !isRecord(existing)) {
      return json(404, { error: 'No chronicle snapshot for this session' });
    }
    const next = {
      ...existing,
      sessionNum: body.sessionNum,
      updatedAt: new Date().toISOString(),
    };
    await writeChronicle(environment, sessionCode, next);
    return json(200, next);
  }
  return json(405, { error: 'Method not allowed' });
}
