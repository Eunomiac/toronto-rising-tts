import { describe, expect, it } from 'vitest';
import { DISTRICT_LAYOUT_BREAKPOINT, isMobileLandscape, resolveImageChrome } from './layoutMode';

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
  it('is false when the viewport matches desktop chrome', () => {
    expect(isMobileLandscape(() => ({ matches: false }))).toBe(false);
  });

  it('is true for landscape phones that miss the desktop wide-and-tall break', () => {
    expect(isMobileLandscape((query) => ({
      matches: query === `(orientation: landscape) and (not (${DISTRICT_LAYOUT_BREAKPOINT}))`,
    }))).toBe(true);
  });
});
