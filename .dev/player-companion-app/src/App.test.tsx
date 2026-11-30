import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const { loadPublicMapDataMock } = vi.hoisted(() => ({
  loadPublicMapDataMock: vi.fn(),
}));

vi.mock('./data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./data')>();
  return { ...actual, loadPublicMapData: loadPublicMapDataMock };
});

vi.mock('./MapView', () => ({
  MapView: ({ onSelect }: { onSelect: (key: string) => void }) => (
    <button type="button" onClick={() => onSelect('Rosedale')}>Select Rosedale on map</button>
  ),
}));

const feature = {
  type: 'Feature' as const,
  geometry: {
    type: 'MultiPolygon' as const,
    coordinates: [[[[-79.4, 43.6], [-79.39, 43.6], [-79.39, 43.61], [-79.4, 43.6]]]],
  },
  properties: {
    key: 'Rosedale',
    name: 'Rosedale',
    kind: 'district' as const,
    sourceElement: 'path' as const,
    fillRule: 'nonzero' as const,
    sourceRingCount: 1,
    huntingDifficulty: 6,
    resonancePlus: 'phlegmatic',
    resonanceMinus: 'melancholic',
    aspectAdvantage: null,
    affair: 3,
    association: 3,
    clout: 3,
    utility: 3,
    aspects: [],
    domainControl: { minor: null, major: null, full: null },
  },
};

const regionFeature = {
  type: 'Feature' as const,
  geometry: feature.geometry,
  properties: {
    key: 'TheRack',
    name: 'The Rack',
    kind: 'region' as const,
    sourceElement: 'path' as const,
    fillRule: 'nonzero' as const,
    sourceRingCount: 1,
  },
};

const mapData = {
  districts: { type: 'FeatureCollection' as const, features: [feature] },
  regions: { type: 'FeatureCollection' as const, features: [regionFeature] },
  sites: { type: 'FeatureCollection' as const, features: [] },
  labels: {
    type: 'FeatureCollection' as const,
    features: [{
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [-79.395, 43.605] },
      properties: { key: 'Rosedale', name: 'Rosedale', kind: 'district' as const },
    }],
  },
  pathDistrict: {
    key: 'PATH' as const,
    name: 'P.A.T.H.',
    huntingDifficulty: 4,
    resonancePlus: 'phlegmatic',
    resonanceMinus: 'choleric',
    aspectAdvantage: null,
    affair: 3,
    association: 3,
    clout: 3,
    utility: 3,
    aspects: [],
    domainControl: { minor: null, major: null, full: null },
  },
  sheetOnlyDistricts: [
    { key: 'Sewers', name: 'The Sewers', huntingDifficulty: null, resonancePlus: 'primal', resonanceMinus: 'sanguine',
    aspectAdvantage: null,
    affair: 3,
    association: 3,
    clout: 3,
    utility: 3,
    aspects: [],
    domainControl: { minor: null, major: null, full: null } },
    { key: 'Streets', name: 'The Streets', huntingDifficulty: 3, resonancePlus: 'choleric', resonanceMinus: 'phlegmatic',
    aspectAdvantage: null,
    affair: 3,
    association: 3,
    clout: 3,
    utility: 3,
    aspects: [],
    domainControl: { minor: null, major: null, full: null } },
    { key: 'Subway', name: 'The Subway', huntingDifficulty: 5, resonancePlus: 'melancholic', resonanceMinus: 'choleric',
    aspectAdvantage: null,
    affair: 3,
    association: 3,
    clout: 3,
    utility: 3,
    aspects: [],
    domainControl: { minor: null, major: null, full: null } },
  ],
  pathRoutes: { type: 'FeatureCollection' as const, features: [] },
  pathEntrances: { type: 'FeatureCollection' as const, features: [] },
  pathInteraction: { type: 'FeatureCollection' as const, features: [] },
  pathLabel: { type: 'FeatureCollection' as const, features: [] },
  cityMarkers: {
    type: 'FeatureCollection' as const,
    features: [{
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [-79.3832, 43.6532] },
      properties: { key: 'Toronto', name: 'Toronto', labelAnchor: 'bottom', labelOffset: [0, 1.35] },
    }],
  },
  basemapMasks: {
    type: 'FeatureCollection' as const,
    features: [],
  },
  basemapMaskLabels: {
    type: 'FeatureCollection' as const,
    features: [],
  },
  manifest: {
    schemaVersion: 7,
    counts: {
      districts: 1,
      regions: 1,
      sites: 0,
      labels: 1,
      pathRoutes: 0,
      pathEntrances: 0,
      pathInteractionCorridors: 0,
      pathLabels: 0,
      cityMarkers: 1,
      basemapMasks: 0,
      basemapMaskLabels: 0,
      sheetDistricts: 1,
      sheetSites: 0,
      sheetOnlyDistricts: 0,
    },
    bounds: [[-79.4, 43.6], [-79.39, 43.61]] as [[number, number], [number, number]],
    sheet: {
      spreadsheetId: 'test',
      fetchedAt: '2026-11-11T00:00:00.000Z',
      snapshotMode: 'validated-cache' as const,
      exports: ['EXPORT_LOCATIONS_DISTRICTS', 'EXPORT_LOCATIONS_SITES'] as const,
      sourceSha256: 'test',
      publicDistrictFields: [],
      publicSiteFields: [],
      sheetOnlyDistricts: [],
    },
    calibration: {
      revision: 1,
      controlPointCount: 0,
      rootMeanSquareErrorMetres: 0,
      residuals: [],
      validationPointCount: 0,
      validationRootMeanSquareErrorMetres: null,
      validationResiduals: [],
    },
    normalization: {
      schemaVersion: 2,
      prioritySource: 'test',
      expansionMetres: 2.35,
      districtsWithOverlapCuts: 0,
      remainingOverlapSquareMetres: 0,
    },
    pathNetwork: {
      fetchedAt: '2026-11-11T00:00:00.000Z',
      osmTimestamp: '2026-11-11T00:00:00.000Z',
      endpoint: 'https://overpass-api.de/api/interpreter',
      bounds: { south: 43.635, west: -79.425, north: 43.672, east: -79.355 },
      querySha256: 'test',
      routeElementIds: [],
      entranceElementIds: [],
      excludedWayIds: [],
      attribution: '© OpenStreetMap contributors',
      licenseUrl: 'https://www.openstreetmap.org/copyright',
    },
  },
};

describe('App district selection', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    loadPublicMapDataMock.mockReset();
    loadPublicMapDataMock.mockResolvedValue(mapData);
  });

  afterEach(() => cleanup());

  it('deselects a district when the same map feature is clicked again', async () => {
    const user = userEvent.setup();
    render(<App />);
    const mapDistrict = await screen.findByRole('button', { name: 'Select Rosedale on map' });

    await user.click(mapDistrict);
    expect(screen.getByTestId('selected-district')).toHaveTextContent('Rosedale');
    expect(window.location.search).toBe('?district=Rosedale');

    await user.click(mapDistrict);
    await waitFor(() => expect(screen.queryByTestId('selected-district')).not.toBeInTheDocument());
    expect(window.location.search).toBe('');
  });

  it('toggles regions from the Map Layers rail into the shareable URL', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Map Layers/i }));
    await user.click(screen.getByRole('button', { name: 'The Rack' }));
    expect(window.location.search).toBe('?layers=districts%2Cregions');
  });

  it('shows PATH as a selectable network district from the rail', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Map Layers/i }));
    await user.click(screen.getByRole('button', { name: 'P.A.T.H.' }));
    const panel = screen.getByTestId('selected-district');
    expect(panel).toHaveTextContent('P.A.T.H.');
    expect(panel.querySelector('.district-panel__droplets')).toHaveAttribute('aria-label', 'Hunting difficulty 4');
    expect(panel.querySelectorAll('img.district-panel__droplet')).toHaveLength(4);
    expect(panel).toHaveTextContent('Phlegmatic');
    expect(panel).toHaveTextContent('Choleric');
    expect(window.location.search).toBe('?district=PATH&layers=districts%2Cpath');
  });

  it('shows loading, empty, and failed-data states clearly', async () => {
    const { unmount } = render(<App />);
    expect(screen.getByText('Opening the city…')).toBeVisible();
    unmount();

    loadPublicMapDataMock.mockResolvedValueOnce({
      ...mapData,
      districts: { type: 'FeatureCollection', features: [] },
      labels: { type: 'FeatureCollection', features: [] },
      manifest: { ...mapData.manifest, counts: { ...mapData.manifest.counts, districts: 0, labels: 0 } },
    });
    render(<App />);
    expect(await screen.findByText('No districts are available in this map release.')).toBeVisible();
    cleanup();

    loadPublicMapDataMock.mockRejectedValueOnce(new Error('offline'));
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Map data could not be loaded.');
    expect(screen.getByRole('alert')).toHaveTextContent('offline');
  });
});
