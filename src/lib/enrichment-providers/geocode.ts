import type { Lead } from '@/types/lead';
import type { EnrichmentProvider } from '@/types/enrichment';

export const geocodeProvider: EnrichmentProvider = {
  type: 'geocode',
  requiredFields: ['address', 'city', 'state'],

  async execute(lead: Lead): Promise<Partial<Lead>> {
    const parts = [lead.address, lead.city, lead.state, lead.zip].filter(Boolean);
    if (parts.length === 0) {
      throw new Error('No address fields available for geocoding');
    }

    // Build a structured query: "street, city, state zip" format
    const streetPart = lead.address || '';
    const cityPart = lead.city || '';
    const stateZip = [lead.state, lead.zip].filter(Boolean).join(' ');
    const structuredParts = [streetPart, cityPart, stateZip].filter(Boolean);
    const query = structuredParts.length > 1 ? structuredParts.join(', ') : parts.join(', ');
    const params = new URLSearchParams({ q: query });

    const res = await fetch(`/api/geocode?${params}`);

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Geocode API HTTP ${res.status}`);
    }

    const data = (await res.json()) as { lat: string; lon: string }[];
    if (!data.length) {
      throw new Error(`No results for "${query}"`);
    }

    return {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon),
    };
  },
};
