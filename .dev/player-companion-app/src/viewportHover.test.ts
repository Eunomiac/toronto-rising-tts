import { describe, expect, it } from 'vitest';
import { usesViewportDistrictHover, viewportCenterPoint } from './viewportHover';

describe('viewportCenterPoint', () => {
  it('returns the middle of the viewport', () => {
    expect(viewportCenterPoint(412, 915)).toEqual({ x: 206, y: 457.5 });
  });
});

describe('usesViewportDistrictHover', () => {
  it('is true when the device has no hover pointer', () => {
    expect(usesViewportDistrictHover(() => ({ matches: true }))).toBe(true);
  });

  it('is false when the device can hover', () => {
    expect(usesViewportDistrictHover(() => ({ matches: false }))).toBe(false);
  });
});
