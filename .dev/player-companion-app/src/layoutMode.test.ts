import { describe, expect, it } from 'vitest';
import { isMobileLandscape, MOBILE_LANDSCAPE_QUERY, resolveImageChrome } from './layoutMode';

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

describe('isMobileLandscape', () => {
  it('uses a width-capped landscape query so full-screen desktop never matches', () => {
    expect(MOBILE_LANDSCAPE_QUERY).toBe('(orientation: landscape) and (max-width: 64rem)');
    expect(isMobileLandscape((query) => ({
      matches: query === MOBILE_LANDSCAPE_QUERY ? false : true,
    }))).toBe(false);
  });

  it('is true for landscape viewports at or under the mobile width ceiling', () => {
    expect(isMobileLandscape((query) => ({
      matches: query === MOBILE_LANDSCAPE_QUERY,
    }))).toBe(true);
  });
});
