import type { Lead, LeadStatus } from '@/types/lead';
import { haversineDistance } from '@/lib/geo-utils';

interface ScoringOrigin {
  lat: number;
  lng: number;
}

// Weight distribution (must sum to 1.0)
const WEIGHTS = {
  proximity: 0.40,
  freshness: 0.25,
  status: 0.20,
  completeness: 0.15,
} as const;

// Status scores (0-100)
const STATUS_SCORES: Record<LeadStatus, number> = {
  qualified: 90,
  new: 80,
  contacted: 60,
  converted: 10,
  lost: 5,
};

// Max distance considered for proximity scoring (km). Beyond this = score 0.
const MAX_PROXIMITY_KM = 100;

// Freshness decay window in days
const FRESHNESS_DECAY_DAYS = 30;

// Fields considered for completeness scoring
const COMPLETENESS_FIELDS: (keyof Lead)[] = [
  'firstName',
  'lastName',
  'company',
  'email',
  'phone',
  'address',
  'city',
  'state',
  'zip',
  'lat',
  'lng',
  'notes',
];

function scoreProximity(lead: Lead, origin: ScoringOrigin): number {
  if (lead.lat === null || lead.lng === null) return 0;
  const distKm = haversineDistance(origin.lat, origin.lng, lead.lat, lead.lng);
  return Math.max(0, 1 - distKm / MAX_PROXIMITY_KM) * 100;
}

function scoreFreshness(lead: Lead, referenceDate: Date): number {
  const created = new Date(lead.createdAt);
  const ageMs = referenceDate.getTime() - created.getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  if (ageDays < 0) return 100; // future date — treat as brand new
  return Math.max(0, 1 - ageDays / FRESHNESS_DECAY_DAYS) * 100;
}

function scoreStatus(lead: Lead): number {
  return STATUS_SCORES[lead.status] ?? 0;
}

function scoreCompleteness(lead: Lead): number {
  const filled = COMPLETENESS_FIELDS.filter((field) => {
    const value = lead[field];
    return value !== null && value !== undefined && value !== '';
  });
  return (filled.length / COMPLETENESS_FIELDS.length) * 100;
}

/**
 * Score a lead on a 0-100 scale.
 *
 * Factors:
 *   - Proximity  (40%) — closeness to origin
 *   - Freshness  (25%) — recency of creation (decays over 30 days)
 *   - Status     (20%) — desirability of current status
 *   - Completeness (15%) — fraction of fields populated
 */
export function scoreLead(
  lead: Lead,
  origin: ScoringOrigin,
  referenceDate: Date = new Date()
): number {
  const proximity = scoreProximity(lead, origin);
  const freshness = scoreFreshness(lead, referenceDate);
  const status = scoreStatus(lead);
  const completeness = scoreCompleteness(lead);

  const raw =
    proximity * WEIGHTS.proximity +
    freshness * WEIGHTS.freshness +
    status * WEIGHTS.status +
    completeness * WEIGHTS.completeness;

  return Math.round(Math.min(100, Math.max(0, raw)));
}

/**
 * Score and sort an array of leads, returning them in descending score order.
 */
export function rankLeads(
  leads: Lead[],
  origin: ScoringOrigin,
  referenceDate: Date = new Date()
): Lead[] {
  return [...leads].sort(
    (a, b) =>
      scoreLead(b, origin, referenceDate) - scoreLead(a, origin, referenceDate)
  );
}
