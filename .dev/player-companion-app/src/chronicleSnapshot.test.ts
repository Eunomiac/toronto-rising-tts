import { describe, expect, it } from 'vitest';
import {
  eligibleDomainClaims,
  emptyChronicleView,
  validateChronicleSnapshot,
  type ChronicleSnapshot,
} from './chronicleSnapshot';

const fixture = (): ChronicleSnapshot => ({
  schemaVersion: 1,
  sessionCode: 'tts-tr',
  updatedAt: '2026-11-30T00:00:00.000Z',
  source: 'live',
  presentDay: { year: 2026, month: 11, day: 30 },
  sources: [
    { key: 'aishe', label: 'Aishe', color: 'Pink' },
    { key: 'coterie', label: 'Coterie' },
  ],
  pcs: {
    aishe: {
      skills: { awareness: 3 },
      clan: 'Ravnos',
      convictions: ['Protect the pack'],
      disciplines: [{
        key: 'animalism',
        base: 2,
        powers: ['Bond Famulus'],
        rituals: [],
        ceremonies: [],
      }],
      beastDebilitation: [{ id: 'b1', title: 'Frenzy echo', displayType: 'theBeast' }],
      touchstones: [{ key: 'enzo', name: 'Enzo' }],
      domainControl: [],
    },
  },
  coterie: {
    domainControl: [
      { district: 'BayStFinancial', tier: 'full', isSuspended: false },
      { district: 'Waterfront', tier: 'major', isSuspended: true },
    ],
  },
  advantages: {
    aishe: [{ name: 'Status', focus: '', label: 'Status', free: 2 }],
  },
  projects: [{
    id: 'p1',
    owner: 'aishe',
    goal: 'Secure the haven',
    phase: 'setup',
    scope: 3,
    increment: 'week',
    die: null,
    startDate: { year: 2026, month: 11, day: 30 },
    endDate: null,
    stakes: [],
  }],
  compulsions: {
    clans: { ravnos: 'Deceit' },
    names: ['Deceit', 'Dominance'],
  },
  chronicleTenets: {
    torontoMustRise: {
      title: 'Toronto Must Rise',
      description: 'Restore the city.',
    },
  },
});

describe('validateChronicleSnapshot', () => {
  it('accepts a full allowlisted payload', () => {
    expect(validateChronicleSnapshot(fixture(), 'tts-tr')).toBeNull();
  });

  it('rejects unexpected top-level fields', () => {
    expect(validateChronicleSnapshot({ ...fixture(), extra: true }, 'tts-tr')).toMatch(/unexpected/i);
  });

  it('rejects sessionCode mismatch', () => {
    expect(validateChronicleSnapshot(fixture(), 'other-session')).toBe('sessionCode mismatch');
  });

  it('accepts specialties and advantage categories from the dashboard push', () => {
    const body = fixture();
    const withExtras: ChronicleSnapshot = {
      ...body,
      pcs: {
        aishe: {
          ...body.pcs.aishe!,
          specialties: [{ skill: 'awareness', name: 'Ambush', type: 'skill', decade: 1990 }],
        },
      },
      advantages: {
        aishe: [{ name: 'Status', focus: '', label: 'Status', free: 2, category: 'merits' }],
      },
    };
    expect(validateChronicleSnapshot(withExtras, 'tts-tr')).toBeNull();
  });

  it('rejects unknown pc keys', () => {
    const bad = fixture() as ChronicleSnapshot & { pcs: Record<string, unknown> };
    const body = {
      ...bad,
      pcs: { ...bad.pcs, notAPc: bad.pcs.aishe },
    };
    expect(validateChronicleSnapshot(body, 'tts-tr')).toMatch(/Unsupported pcs key/);
  });
});

describe('eligibleDomainClaims', () => {
  it('drops suspended claims', () => {
    expect(eligibleDomainClaims(fixture().coterie.domainControl).map((c) => c.district)).toEqual([
      'BayStFinancial',
    ]);
  });
});

describe('emptyChronicleView', () => {
  it('returns blank lists for R18 empty store', () => {
    const empty = emptyChronicleView();
    expect(empty.presentDay).toBeNull();
    expect(empty.sources).toEqual([]);
    expect(empty.projects).toEqual([]);
  });
});
