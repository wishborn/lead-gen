import type { Lead } from '@/types/lead';
import type { EnrichmentProvider } from '@/types/enrichment';

export const apolloProvider: EnrichmentProvider = {
  type: 'apollo',
  requiredFields: [],
  conditional: true,

  async execute(lead: Lead): Promise<Partial<Lead>> {
    if (!lead.firstName && !lead.lastName && !lead.company) {
      throw new Error('No contact name or company for Apollo lookup');
    }

    // Try to extract domain from email
    let domain: string | undefined;
    if (lead.email && lead.email.includes('@')) {
      domain = lead.email.split('@')[1];
    }

    const res = await fetch('/api/apollo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: lead.firstName,
        lastName: lead.lastName,
        company: lead.company,
        domain,
        city: lead.city,
        state: lead.state,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Apollo API failed (HTTP ${res.status})`);
    }

    const data = await res.json();

    return {
      __providerData: {
        contactTitle: data.contactTitle || null,
        contactEmail: data.contactEmail || null,
        contactLinkedIn: data.contactLinkedIn || null,
        companySeniority: data.companySeniority || null,
        companyLinkedIn: data.companyLinkedIn || null,
        industry: data.industry || null,
        employeeCount: data.employeeCount || null,
        companyFunding: data.companyFunding || null,
      },
    } as unknown as Partial<Lead>;
  },
};
