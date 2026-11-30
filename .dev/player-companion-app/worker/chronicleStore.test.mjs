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

test('validateChronicleSnapshot accepts a minimal empty document', () => {
  assert.equal(validateChronicleSnapshot(fixture, 'tts-tr1'), null);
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
