import { describe, expect, it } from 'vitest';
import {
  districtFocusCenter,
  districtLabelLngLat,
  offsetLngLatByRefPixels,
} from './district-html-labels';
import type { DistrictFeatureCollection, MapLabelCollection } from './types';

describe('offsetLngLatByRefPixels', () => {
  it('returns the same point when the pixel offset is zero', () => {
    expect(offsetLngLatByRefPixels(-79.4, 43.65, 0, 0)).toEqual([-79.4, 43.65]);
  });

  it('moves north when the design offset is negative Y', () => {
    const [lng, lat] = offsetLngLatByRefPixels(-79.4, 43.65, 0, -100);
    expect(lng).toBeCloseTo(-79.4, 6);
    expect(lat).toBeGreaterThan(43.65);
  });

  it('moves east when the design offset is positive X', () => {
    const [lng, lat] = offsetLngLatByRefPixels(-79.4, 43.65, 300, 0);
    expect(lng).toBeGreaterThan(-79.4);
    expect(lat).toBeCloseTo(43.65, 5);
  });
});

describe('districtLabelLngLat', () => {
  it('applies Waterfront’s authored pixel nudge as a geographic delta', () => {
    const base: [number, number] = [-79.38, 43.64];
    const [lng, lat] = districtLabelLngLat('Waterfront', base);
    expect(lng).toBeCloseTo(base[0], 6);
    expect(lat).toBeGreaterThan(base[1]);
  });

  it('leaves districts without a nudge at their catalog coordinates', () => {
    const base: [number, number] = [-79.3973926, 43.6717204];
    expect(districtLabelLngLat('Yorkville', base)).toEqual(base);
  });
});

describe('districtFocusCenter', () => {
  const districts = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { key: 'CentreIsland', name: 'Centre Island' },
        geometry: {
          type: 'MultiPolygon',
          // Wide water-heavy bbox south/west of the label — old focus would pan into the lake.
          coordinates: [[[
            [-79.40, 43.60],
            [-79.35, 43.60],
            [-79.35, 43.63],
            [-79.40, 43.63],
            [-79.40, 43.60],
          ]]],
        },
      },
    ],
  } as unknown as DistrictFeatureCollection;

  const labels = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { key: 'CentreIsland', name: 'Centre Island', kind: 'district' },
        geometry: { type: 'Point', coordinates: [-79.371, 43.619] },
      },
    ],
  } as MapLabelCollection;

  it('centers on the district label (with design offsets), not the polygon midpoint', () => {
    const center = districtFocusCenter('CentreIsland', districts, labels);
    expect(center).toEqual(districtLabelLngLat('CentreIsland', [-79.371, 43.619]));
    const midpoint: [number, number] = [(-79.40 + -79.35) / 2, (43.60 + 43.63) / 2];
    expect(center![0]).not.toBeCloseTo(midpoint[0], 3);
    expect(center![1]).not.toBeCloseTo(midpoint[1], 3);
  });
});
