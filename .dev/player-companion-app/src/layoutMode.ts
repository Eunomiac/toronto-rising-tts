export type DistrictLayoutMode = 'auto' | 'image' | 'panel';

export const DISTRICT_LAYOUT_STORAGE_KEY = 'toronto-rising-player-map-district-layout';
/** Width ceiling for phone / small-tablet chrome (1024px). Desktop is anything wider. */
export const MOBILE_MAX_WIDTH = '64rem';
/** Desktop image / side-panel chrome — width only so short desktop windows stay desktop. */
export const DISTRICT_LAYOUT_BREAKPOINT = `(min-width: ${MOBILE_MAX_WIDTH})`;
export const MOBILE_VIEWPORT_QUERY = `(max-width: ${MOBILE_MAX_WIDTH})`;
export const MOBILE_LANDSCAPE_QUERY = `(orientation: landscape) and (max-width: ${MOBILE_MAX_WIDTH})`;
export const MOBILE_PORTRAIT_QUERY = `(orientation: portrait) and (max-width: ${MOBILE_MAX_WIDTH})`;

export function isMobileViewport(
  matchMediaImpl: (query: string) => { matches: boolean } = window.matchMedia.bind(window),
) {
  return matchMediaImpl(MOBILE_VIEWPORT_QUERY).matches;
}

export function isMobileLandscape(
  matchMediaImpl: (query: string) => { matches: boolean } = window.matchMedia.bind(window),
) {
  return matchMediaImpl(MOBILE_LANDSCAPE_QUERY).matches;
}

export function isMobilePortrait(
  matchMediaImpl: (query: string) => { matches: boolean } = window.matchMedia.bind(window),
) {
  return matchMediaImpl(MOBILE_PORTRAIT_QUERY).matches;
}

export function readStoredLayoutMode(): DistrictLayoutMode {
  try {
    const value = window.localStorage.getItem(DISTRICT_LAYOUT_STORAGE_KEY);
    if (value === 'auto' || value === 'image' || value === 'panel') return value;
  } catch {
    // ignore
  }
  return 'auto';
}

export function storeLayoutMode(mode: DistrictLayoutMode) {
  try {
    window.localStorage.setItem(DISTRICT_LAYOUT_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

/** Resolve Auto against the desktop break (wide + tall). Forced modes ignore viewport. */
export function resolveImageChrome(mode: DistrictLayoutMode, matchesDesktop: boolean) {
  if (mode === 'image') return true;
  if (mode === 'panel') return false;
  return matchesDesktop;
}
