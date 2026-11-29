export const CARD_ZOOM_MIN = 1;
export const CARD_ZOOM_MAX = 4;
export const CARD_DOUBLE_TAP_SCALE = 2;

export type CardZoomTransform = {
  scale: number;
  x: number;
  y: number;
};

export function identityCardZoom(): CardZoomTransform {
  return { scale: 1, x: 0, y: 0 };
}

export function clampCardScale(scale: number): number {
  return Math.min(CARD_ZOOM_MAX, Math.max(CARD_ZOOM_MIN, scale));
}

/**
 * Scale around a focal point in viewport coordinates.
 * The CSS transform is `translate(x, y) scale(s)` with origin at the stage center.
 */
export function scaleAroundPoint(
  current: CardZoomTransform,
  nextScale: number,
  focalX: number,
  focalY: number,
  viewportWidth: number,
  viewportHeight: number,
): CardZoomTransform {
  const scale = clampCardScale(nextScale);
  if (scale <= CARD_ZOOM_MIN) return identityCardZoom();
  const ratio = scale / current.scale;
  const cx = viewportWidth / 2;
  const cy = viewportHeight / 2;
  return {
    scale,
    x: (focalX - cx) * (1 - ratio) + current.x * ratio,
    y: (focalY - cy) * (1 - ratio) + current.y * ratio,
  };
}

export function panCardZoom(current: CardZoomTransform, dx: number, dy: number): CardZoomTransform {
  if (current.scale <= CARD_ZOOM_MIN) return current;
  return { ...current, x: current.x + dx, y: current.y + dy };
}

export function toggleDoubleTapZoom(
  current: CardZoomTransform,
  focalX: number,
  focalY: number,
  viewportWidth: number,
  viewportHeight: number,
): CardZoomTransform {
  if (current.scale > CARD_ZOOM_MIN + 0.01) return identityCardZoom();
  return scaleAroundPoint(
    current,
    CARD_DOUBLE_TAP_SCALE,
    focalX,
    focalY,
    viewportWidth,
    viewportHeight,
  );
}

export function pinchDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pinchMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
