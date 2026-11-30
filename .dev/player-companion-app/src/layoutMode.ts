export type DistrictLayoutMode = 'auto' | 'image' | 'panel';

export const DISTRICT_LAYOUT_STORAGE_KEY = 'toronto-rising-player-map-district-layout';
/** Desktop image chrome needs a wide *and* tall viewport — landscape phones stay on the text panel. */
export const DISTRICT_LAYOUT_BREAKPOINT = '(min-width: 52rem) and (min-height: 40rem)';
/**
 * Width ceiling for phone / small-tablet chrome (1024px). Horizontal mobile styles also
 * require landscape — never match a full-screen desktop monitor on width alone.
 */
export const MOBILE_MAX_WIDTH = '64rem';
export const MOBILE_LANDSCAPE_QUERY = `(orientation: landscape) and (max-width: ${MOBILE_MAX_WIDTH})`;

export function isMobileLandscape(
  matchMediaImpl: (query: string) => { matches: boolean } = window.matchMedia.bind(window),
) {
  return matchMediaImpl(MOBILE_LANDSCAPE_QUERY).matches;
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
