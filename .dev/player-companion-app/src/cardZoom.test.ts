import { describe, expect, it } from 'vitest';
import {
  CARD_DOUBLE_TAP_SCALE,
  CARD_ZOOM_MAX,
  clampCardScale,
  identityCardZoom,
  panCardZoom,
  pinchDistance,
  pinchMidpoint,
  scaleAroundPoint,
  toggleDoubleTapZoom,
} from './cardZoom';

describe('clampCardScale', () => {
  it('keeps scale between 1 and 4', () => {
    expect(clampCardScale(0.2)).toBe(1);
    expect(clampCardScale(2)).toBe(2);
    expect(clampCardScale(9)).toBe(CARD_ZOOM_MAX);
  });
});

describe('scaleAroundPoint', () => {
  it('keeps a center focal point still when doubling scale', () => {
    expect(scaleAroundPoint(identityCardZoom(), 2, 200, 300, 400, 600)).toEqual({
      scale: 2,
      x: 0,
      y: 0,
    });
  });

  it('shifts so an off-center focal point stays under the fingers', () => {
    const next = scaleAroundPoint(identityCardZoom(), 2, 300, 300, 400, 600);
    expect(next.scale).toBe(2);
    expect(next.x).toBe(-100);
    expect(next.y).toBe(0);
  });

  it('resets translation when scale returns to 1', () => {
    expect(scaleAroundPoint({ scale: 2, x: -40, y: 10 }, 1, 200, 300, 400, 600)).toEqual(
      identityCardZoom(),
    );
  });
});

describe('panCardZoom', () => {
  it('does not pan at 1x', () => {
    expect(panCardZoom(identityCardZoom(), 12, -8)).toEqual(identityCardZoom());
  });

  it('pans while zoomed in', () => {
    expect(panCardZoom({ scale: 2, x: 4, y: 6 }, 10, -3)).toEqual({ scale: 2, x: 14, y: 3 });
  });
});

describe('toggleDoubleTapZoom', () => {
  it('zooms to 2x from rest', () => {
    const next = toggleDoubleTapZoom(identityCardZoom(), 200, 300, 400, 600);
    expect(next.scale).toBe(CARD_DOUBLE_TAP_SCALE);
  });

  it('returns to 1x from a zoomed card', () => {
    expect(toggleDoubleTapZoom({ scale: 2, x: 20, y: -8 }, 10, 10, 400, 600)).toEqual(
      identityCardZoom(),
    );
  });
});

describe('pinch helpers', () => {
  it('measures distance and midpoint', () => {
    expect(pinchDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(pinchMidpoint({ x: 0, y: 10 }, { x: 10, y: 0 })).toEqual({ x: 5, y: 5 });
  });
});
