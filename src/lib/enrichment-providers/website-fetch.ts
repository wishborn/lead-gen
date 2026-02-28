import type { Lead } from '@/types/lead';
import type { EnrichmentProvider, ProviderResults } from '@/types/enrichment';

export const websiteFetchProvider: EnrichmentProvider = {
  type: 'website-fetch',
  requiredFields: [],
  conditional: true,

  async execute(lead: Lead, priorResults?: ProviderResults): Promise<Partial<Lead>> {
    // Get URL from prior providers
    const url = priorResults?.googlePlaces?.website
      || priorResults?.webSearch?.website
      || null;

    if (!url) {
      throw new Error('No website URL found from prior providers');
    }

    const res = await fetch('/api/website-extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Website extract failed (HTTP ${res.status})`);
    }

    const data = await res.json();

    return {
      __providerData: {
        text: data.text,
        url: data.url,
      },
    } as unknown as Partial<Lead>;
  },
};
