import type { Lead } from '@/types/lead';
import { haversineDistance } from '@/lib/geo-utils';

interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Nearest-neighbor TSP heuristic for route optimization.
 *
 * Starting from `origin`, repeatedly selects the nearest unvisited lead
 * until all leads have been visited. Leads without coordinates are appended
 * at the end in their original order.
 *
 * @param origin  - Daily starting point (lat/lng)
 * @param leads   - Array of leads to visit
 * @returns       - Ordered array of leads representing the optimal route
 */
export function optimizeRoute(origin: LatLng, leads: Lead[]): Lead[] {
  const withCoords = leads.filter((l) => l.lat !== null && l.lng !== null);
  const withoutCoords = leads.filter((l) => l.lat === null || l.lng === null);

  const unvisited = new Set(withCoords.map((_, i) => i));
  const route: Lead[] = [];
  let currentLat = origin.lat;
  let currentLng = origin.lng;

  while (unvisited.size > 0) {
    let nearestIdx = -1;
    let nearestDist = Infinity;

    for (const idx of unvisited) {
      const lead = withCoords[idx];
      const dist = haversineDistance(currentLat, currentLng, lead.lat!, lead.lng!);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = idx;
      }
    }

    const nearest = withCoords[nearestIdx];
    route.push(nearest);
    unvisited.delete(nearestIdx);
    currentLat = nearest.lat!;
    currentLng = nearest.lng!;
  }

  return [...route, ...withoutCoords];
}

/**
 * Calculate the total distance (km) of a route starting from origin.
 */
export function routeTotalDistance(origin: LatLng, route: Lead[]): number {
  const withCoords = route.filter((l) => l.lat !== null && l.lng !== null);
  if (withCoords.length === 0) return 0;

  let total = haversineDistance(origin.lat, origin.lng, withCoords[0].lat!, withCoords[0].lng!);
  for (let i = 1; i < withCoords.length; i++) {
    total += haversineDistance(
      withCoords[i - 1].lat!,
      withCoords[i - 1].lng!,
      withCoords[i].lat!,
      withCoords[i].lng!
    );
  }
  return total;
}
