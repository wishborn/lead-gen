import type { Lead } from '@/types/lead';

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculate the great-circle distance between two points using the Haversine formula.
 * Returns distance in kilometers.
 */
export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Sort leads by ascending distance from the given origin point.
 * Leads without coordinates are placed at the end.
 */
export function sortByDistance(
  origin: { lat: number; lng: number },
  leads: Lead[]
): Lead[] {
  return [...leads].sort((a, b) => {
    const hasA = a.lat !== null && a.lng !== null;
    const hasB = b.lat !== null && b.lng !== null;

    if (!hasA && !hasB) return 0;
    if (!hasA) return 1;
    if (!hasB) return -1;

    const distA = haversineDistance(origin.lat, origin.lng, a.lat!, a.lng!);
    const distB = haversineDistance(origin.lat, origin.lng, b.lat!, b.lng!);
    return distA - distB;
  });
}

export interface NearbyLead {
  lead: Lead;
  distanceMiles: number;
}

const KM_TO_MILES = 0.621371;

/** Find the closest geocoded leads to a given lead, sorted by distance. */
export function findNearbyLeads(
  target: Lead,
  allLeads: Lead[],
  limit = 5,
): NearbyLead[] {
  if (target.lat === null || target.lng === null) return [];

  return allLeads
    .filter((l) => l.id !== target.id && l.lat !== null && l.lng !== null)
    .map((l) => ({
      lead: l,
      distanceMiles:
        haversineDistance(
          target.lat as number,
          target.lng as number,
          l.lat as number,
          l.lng as number,
        ) * KM_TO_MILES,
    }))
    .sort((a, b) => a.distanceMiles - b.distanceMiles)
    .slice(0, limit);
}

/** Format distance for display. */
export function formatDistance(miles: number): string {
  if (miles < 0.1) return '< 0.1 mi';
  if (miles < 10) return `${miles.toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}
