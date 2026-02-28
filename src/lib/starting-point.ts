const STORAGE_KEY = 'b2b_starting_point';

export interface StartingPoint {
  lat: number;
  lng: number;
  label: string;
}

// Default to geographic center of the contiguous US
const DEFAULT_STARTING_POINT: StartingPoint = {
  lat: 39.8283,
  lng: -98.5795,
  label: 'Default (US Center)',
};

/**
 * Retrieve the stored daily starting point.
 * Falls back to the default location if nothing is saved.
 */
export function getStartingPoint(): StartingPoint {
  if (typeof window === 'undefined') return DEFAULT_STARTING_POINT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STARTING_POINT;
    const parsed = JSON.parse(raw) as StartingPoint;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      typeof parsed.label === 'string'
    ) {
      return parsed;
    }
    return DEFAULT_STARTING_POINT;
  } catch {
    return DEFAULT_STARTING_POINT;
  }
}

/**
 * Persist the daily starting point to localStorage.
 */
export function setStartingPoint(point: StartingPoint): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(point));
}

/**
 * Clear the stored starting point, reverting to the default.
 */
export function clearStartingPoint(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}
