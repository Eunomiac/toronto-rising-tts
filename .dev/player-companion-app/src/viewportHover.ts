export type ScreenPoint = { x: number; y: number };

/** Touch / coarse / no-hover devices use the map viewport as the hover stand-in. */
export function usesViewportDistrictHover(
  matchMediaImpl: (query: string) => { matches: boolean } = window.matchMedia.bind(window),
): boolean {
  return matchMediaImpl('(hover: none)').matches
    || matchMediaImpl('(pointer: coarse)').matches;
}

/**
 * Pick a hover sample point in the visible map. When the district panel covers
 * the bottom of the canvas, bias upward so pan-highlight does not go idle.
 */
export function viewportHoverPoint(
  width: number,
  height: number,
  bottomOcclusionPx = 0,
): ScreenPoint {
  const usableHeight = Math.max(48, height - Math.max(0, bottomOcclusionPx));
  return { x: width / 2, y: usableHeight / 2 };
}

export function viewportCenterPoint(width: number, height: number): ScreenPoint {
  return viewportHoverPoint(width, height, 0);
}
