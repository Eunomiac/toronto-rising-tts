export type ScreenPoint = { x: number; y: number };

/** Devices without a real hover pointer use the map viewport as the hover stand-in. */
export function usesViewportDistrictHover(
  matchMediaImpl: (query: string) => { matches: boolean } = window.matchMedia.bind(window),
): boolean {
  return matchMediaImpl('(hover: none)').matches;
}

export function viewportCenterPoint(width: number, height: number): ScreenPoint {
  return { x: width / 2, y: height / 2 };
}
