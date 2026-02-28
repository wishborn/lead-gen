import type { Lead } from '@/types/lead';
import type { EnrichmentProvider } from '@/types/enrichment';

export const webSearchProvider: EnrichmentProvider = {
  type: 'web-search',
  requiredFields: ['company'],
  conditional: true,

  async execute(lead: Lead): Promise<Partial<Lead>> {
    const parts = [lead.company, lead.city, lead.state].filter(Boolean);
    if (parts.length === 0) throw new Error('No info for web search');

    const res = await fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: parts.join(' ') }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Search API failed (HTTP ${res.status})`);
    }

    const data = await res.json();

    return {
      __providerData: {
        website: data.website,
        knowledgeGraphDescription: data.knowledgeGraph?.description || null,
        socialProfiles: Object.keys(data.socialProfiles || {}).length > 0 ? data.socialProfiles : null,
        snippets: data.snippets || [],
      },
    } as unknown as Partial<Lead>;
  },
};
