import { describe, expect, it } from 'vitest';
import { usesViewportDistrictHover, viewportCenterPoint, viewportHoverPoint } from './viewportHover';

describe('viewportCenterPoint', () => {
  it('returns the middle of the viewport', () => {
    expect(viewportCenterPoint(412, 915)).toEqual({ x: 206, y: 457.5 });
  });
});

describe('viewportHoverPoint', () => {
  it('biases upward when the bottom of the map is covered', () => {
    expect(viewportHoverPoint(412, 915, 300)).toEqual({ x: 206, y: 307.5 });
  });
});

describe('usesViewportDistrictHover', () => {
  it('is true when the device has no hover pointer', () => {
    expect(usesViewportDistrictHover((query) => ({ matches: query.includes('hover: none') }))).toBe(true);
  });

  it('is true when the device uses a coarse pointer', () => {
    expect(usesViewportDistrictHover((query) => ({ matches: query.includes('pointer: coarse') }))).toBe(true);
  });

  it('is false when the device can hover with a fine pointer', () => {
    expect(usesViewportDistrictHover(() => ({ matches: false }))).toBe(false);
  });
});
