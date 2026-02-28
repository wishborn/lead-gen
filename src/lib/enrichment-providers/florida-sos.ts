import type { Lead } from '@/types/lead';
import type { EnrichmentProvider } from '@/types/enrichment';

export const floridaSosProvider: EnrichmentProvider = {
  type: 'florida-sos',
  requiredFields: ['company'],
  conditional: true,

  async execute(lead: Lead): Promise<Partial<Lead>> {
    if (lead.state?.toUpperCase() !== 'FL') {
      throw new Error('Florida SOS only applies to FL leads');
    }
    if (!lead.company) {
      throw new Error('No company name for SOS lookup');
    }

    const res = await fetch('/api/florida-sos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ company: lead.company }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Florida SOS failed (HTTP ${res.status})`);
    }

    const data = await res.json();

    return {
      __providerData: {
        status: data.status,
        incorporationDate: data.incorporationDate,
        companyType: data.companyType,
        officers: data.officers,
        registeredAgent: data.registeredAgent,
      },
    } as unknown as Partial<Lead>;
  },
};
