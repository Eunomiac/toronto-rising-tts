/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest';
import { eventOnCardSurface, pointOnContainedImage } from './cardSurface';

function fakeImage(opts: {
  left: number;
  top: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
}): HTMLImageElement {
  const img = document.createElement('img');
  img.setAttribute('data-card-surface', '');
  Object.defineProperty(img, 'naturalWidth', { value: opts.naturalWidth });
  Object.defineProperty(img, 'naturalHeight', { value: opts.naturalHeight });
  img.getBoundingClientRect = () => ({
    x: opts.left,
    y: opts.top,
    left: opts.left,
    top: opts.top,
    right: opts.left + opts.width,
    bottom: opts.top + opts.height,
    width: opts.width,
    height: opts.height,
    toJSON: () => ({}),
  });
  return img;
}

describe('pointOnContainedImage', () => {
  it('treats letterboxed padding as outside a contain-fitted image', () => {
    // Layout box 200×200; 100×50 image → content 200×100 centered vertically.
    const img = fakeImage({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      naturalWidth: 100,
      naturalHeight: 50,
    });
    expect(pointOnContainedImage(img, 100, 100)).toBe(true);
    expect(pointOnContainedImage(img, 100, 20)).toBe(false);
    expect(pointOnContainedImage(img, 100, 180)).toBe(false);
  });
});

describe('eventOnCardSurface', () => {
  it('closes (outside) when the click is on letterboxed padding of a card image', () => {
    const img = fakeImage({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      naturalWidth: 100,
      naturalHeight: 50,
    });
    document.body.append(img);
    expect(eventOnCardSurface({ target: img, clientX: 8, clientY: 8 })).toBe(false);
    expect(eventOnCardSurface({ target: img, clientX: 100, clientY: 100 })).toBe(true);
    img.remove();
  });

  it('keeps non-image card surfaces as full hit targets', () => {
    const el = document.createElement('button');
    el.setAttribute('data-card-surface', '');
    document.body.append(el);
    expect(eventOnCardSurface({ target: el, clientX: 0, clientY: 0 })).toBe(true);
    el.remove();
  });
});
