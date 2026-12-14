import assert from 'node:assert/strict';
import test from 'node:test';
import { handleChronicleRequest, validateChronicleSnapshot } from './chronicleStore.js';

const fixture = {
  schemaVersion: 1,
  sessionCode: 'tts-tr1',
  updatedAt: '2026-11-30T00:00:00.000Z',
  source: 'offline',
  presentDay: null,
  sources: [],
  pcs: {},
  coterie: { domainControl: [] },
  advantages: {},
  projects: [],
  compulsions: { clans: {}, names: [] },
  chronicleTenets: {},
};

const pcSlice = (extra = {}) => ({
  skills: { awareness: 3 },
  clan: 'Gangrel',
  convictions: [],
  disciplines: [],
  beastDebilitation: [],
  touchstones: [],
  domainControl: [],
  ...extra,
});

test('validateChronicleSnapshot accepts a minimal empty document', () => {
  assert.equal(validateChronicleSnapshot(fixture, 'tts-tr1'), null);
});

test('validateChronicleSnapshot accepts specialties and advantage categories', () => {
  const body = {
    ...fixture,
    pcs: {
      fomorach: pcSlice({
        specialties: [
          { skill: 'awareness', name: 'Ambush', type: 'skill', decade: 1990 },
        ],
      }),
    },
    advantages: {
      fomorach: [{ name: 'Allies', focus: '', label: 'Allies', free: 2, category: 'backgrounds' }],
    },
  };
  assert.equal(validateChronicleSnapshot(body, 'tts-tr1'), null);
  assert.equal(validateChronicleSnapshot({
    ...body,
    pcs: { fomorach: pcSlice() },
    advantages: { fomorach: [{ name: 'Allies', focus: '', label: 'Allies', free: 2 }] },
  }, 'tts-tr1'), null);
});

test('validateChronicleSnapshot rejects a bad specialty or advantage category', () => {
  const specialties = {
    ...fixture,
    pcs: { fomorach: pcSlice({ specialties: [{ skill: 'awareness' }] }) },
  };
  assert.match(validateChronicleSnapshot(specialties, 'tts-tr1'), /specialties\[0\]\.name is required/);
  const category = {
    ...fixture,
    advantages: {
      fomorach: [{ name: 'Allies', focus: '', label: 'Allies', free: 2, category: 'loot' }],
    },
  };
  assert.match(validateChronicleSnapshot(category, 'tts-tr1'), /category must be backgrounds\|merits/);
});

test('GET chronicle is 404 until POST; POST requires host secret', async () => {
  const environment = {};
  const auth = {
    hostOk: (request) => request.headers.get('x-host-secret') === 'host-secret',
  };

  const missing = await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle'),
    environment,
    auth,
  );
  assert.equal(missing.status, 404);

  const denied = await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fixture),
    }),
    environment,
    auth,
  );
  assert.equal(denied.status, 401);

  const posted = await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-host-secret': 'host-secret' },
      body: JSON.stringify(fixture),
    }),
    environment,
    auth,
  );
  assert.equal(posted.status, 200);

  const got = await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle'),
    environment,
    auth,
  );
  assert.equal(got.status, 200);
  assert.deepEqual(await got.json(), fixture);
});

test('PATCH sessionNum accepts Storyteller auth and merges into the snapshot', async () => {
  const environment = {};
  const auth = {
    hostOk: () => false,
    storytellerOk: async (request) => {
      const url = new URL(request.url);
      const role = url.searchParams.get('role') || request.headers.get('x-project-role') || '';
      return !role || role === 'storyteller';
    },
  };

  await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-host-secret': 'host-secret' },
      body: JSON.stringify(fixture),
    }),
    environment,
    { hostOk: () => true },
  );

  const denied = await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle?role=player', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-project-role': 'player' },
      body: JSON.stringify({ sessionNum: 12 }),
    }),
    environment,
    auth,
  );
  assert.equal(denied.status, 401);

  const patched = await handleChronicleRequest(
    new Request('https://example.test/api/session/tts-tr1/chronicle?role=storyteller', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-project-role': 'storyteller' },
      body: JSON.stringify({ sessionNum: 12 }),
    }),
    environment,
    auth,
  );
  assert.equal(patched.status, 200);
  const body = await patched.json();
  assert.equal(body.sessionNum, 12);
  assert.equal(body.sessionCode, 'tts-tr1');
});
