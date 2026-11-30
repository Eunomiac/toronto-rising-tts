import { describe, expect, it } from 'vitest';
import {
  DISTRICT_LAYOUT_BREAKPOINT,
  isMobileLandscape,
  isMobilePortrait,
  isMobileViewport,
  MOBILE_LANDSCAPE_QUERY,
  MOBILE_PORTRAIT_QUERY,
  MOBILE_VIEWPORT_QUERY,
  resolveImageChrome,
} from './layoutMode';

describe('resolveImageChrome', () => {
  it('forces image or panel regardless of viewport', () => {
    expect(resolveImageChrome('image', false)).toBe(true);
    expect(resolveImageChrome('panel', true)).toBe(false);
  });

  it('uses the desktop media query in auto mode', () => {
    expect(resolveImageChrome('auto', true)).toBe(true);
    expect(resolveImageChrome('auto', false)).toBe(false);
  });
});

describe('mobile width gates', () => {
  it('uses a 64rem width ceiling for phone vs desktop', () => {
    expect(MOBILE_VIEWPORT_QUERY).toBe('(max-width: 64rem)');
    expect(DISTRICT_LAYOUT_BREAKPOINT).toBe('(min-width: 64rem)');
    expect(MOBILE_PORTRAIT_QUERY).toBe('(orientation: portrait) and (max-width: 64rem)');
    expect(MOBILE_LANDSCAPE_QUERY).toBe('(orientation: landscape) and (max-width: 64rem)');
  });

  it('does not treat a wide desktop viewport as mobile', () => {
    expect(isMobileViewport((query) => ({ matches: query === MOBILE_VIEWPORT_QUERY ? false : true }))).toBe(false);
    expect(isMobilePortrait(() => ({ matches: false }))).toBe(false);
    expect(isMobileLandscape(() => ({ matches: false }))).toBe(false);
  });

  it('recognizes phone portrait and landscape under the width ceiling', () => {
    expect(isMobileViewport((query) => ({ matches: query === MOBILE_VIEWPORT_QUERY }))).toBe(true);
    expect(isMobilePortrait((query) => ({ matches: query === MOBILE_PORTRAIT_QUERY }))).toBe(true);
    expect(isMobileLandscape((query) => ({ matches: query === MOBILE_LANDSCAPE_QUERY }))).toBe(true);
  });
});
