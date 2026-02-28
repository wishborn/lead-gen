import type { Lead } from '@/types/lead';
import type { EnrichmentProvider } from '@/types/enrichment';

export const googlePlacesProvider: EnrichmentProvider = {
  type: 'google-places',
  requiredFields: ['company'],
  conditional: true,

  async execute(lead: Lead): Promise<Partial<Lead>> {
    if (!lead.company && !lead.address) {
      throw new Error('No company or address for Places lookup');
    }

    const res = await fetch('/api/places', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: lead.address,
        company: lead.company,
        city: lead.city,
        state: lead.state,
        zip: lead.zip,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Places API failed (HTTP ${res.status})`);
    }

    const data = await res.json();

    return {
      __providerData: {
        placeId: data.placeId,
        name: data.name,
        phone: data.phone,
        website: data.website,
        rating: data.rating,
        reviewCount: data.reviewCount,
        hours: data.hours,
        category: data.category,
      },
    } as unknown as Partial<Lead>;
  },
};
