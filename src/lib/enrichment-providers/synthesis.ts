import type { Lead, LeadResearch } from '@/types/lead';
import type { EnrichmentProvider, ProviderResults } from '@/types/enrichment';

export const synthesisProvider: EnrichmentProvider = {
  type: 'synthesis',
  requiredFields: [],

  async execute(lead: Lead, priorResults?: ProviderResults): Promise<Partial<Lead>> {
    if (!lead.company && !lead.firstName && !lead.lastName && !lead.address) {
      throw new Error('No identifying information available for synthesis');
    }

    const res = await fetch('/api/enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lead, providerData: priorResults || {} }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const leadLabel = lead.company || `${lead.firstName} ${lead.lastName}`.trim() || lead.address || lead.id;
      throw new Error(body.error || `Synthesis failed for "${leadLabel}" (HTTP ${res.status})`);
    }

    const data = await res.json();

    // Count how many sources contributed data
    const sources: string[] = [];
    if (priorResults?.geocode) sources.push('geocode');
    if (priorResults?.googlePlaces) sources.push('Google Places');
    if (priorResults?.webSearch) sources.push('Web Search');
    if (priorResults?.websiteFetch) sources.push('Website');
    if (priorResults?.apollo) sources.push('Apollo');
    if (priorResults?.floridaSos) sources.push('Florida SOS');
    sources.push('AI Synthesis');

    // Determine confidence
    const dataSourceCount = sources.length - 1; // exclude AI Synthesis itself
    const confidence: 'high' | 'medium' | 'low' =
      dataSourceCount >= 3 ? 'high' : dataSourceCount >= 1 ? 'medium' : 'low';

    const research: LeadResearch = {
      // Core fields from Claude synthesis
      companyName: data.companyName ?? '',
      contactTitle: data.contactTitle ?? priorResults?.apollo?.contactTitle ?? '',
      companyDescription: data.companyDescription ?? '',
      industry: data.industry ?? priorResults?.apollo?.industry ?? '',
      estimatedSize: data.estimatedSize ?? priorResults?.apollo?.employeeCount ?? '',
      website: data.website ?? priorResults?.googlePlaces?.website ?? priorResults?.webSearch?.website ?? '',
      talkingPoints: Array.isArray(data.talkingPoints) ? data.talkingPoints : [],
      insights: data.insights ?? '',
      researchedAt: new Date().toISOString(),

      // Google Places
      googlePlaceId: priorResults?.googlePlaces?.placeId,
      verifiedPhone: priorResults?.googlePlaces?.phone ?? undefined,
      verifiedWebsite: priorResults?.googlePlaces?.website ?? undefined,
      googleRating: priorResults?.googlePlaces?.rating ?? undefined,
      googleReviewCount: priorResults?.googlePlaces?.reviewCount ?? undefined,
      businessHours: priorResults?.googlePlaces?.hours ?? undefined,
      businessCategory: priorResults?.googlePlaces?.category ?? undefined,

      // Apollo
      contactEmail: priorResults?.apollo?.contactEmail ?? undefined,
      contactLinkedIn: priorResults?.apollo?.contactLinkedIn ?? undefined,
      companyLinkedIn: priorResults?.apollo?.companyLinkedIn ?? undefined,
      companyFunding: priorResults?.apollo?.companyFunding ?? undefined,
      companySeniority: priorResults?.apollo?.companySeniority ?? undefined,

      // Florida SOS
      incorporationDate: priorResults?.floridaSos?.incorporationDate ?? undefined,
      businessStatus: priorResults?.floridaSos?.status ?? undefined,
      companyType: priorResults?.floridaSos?.companyType ?? undefined,
      officers: priorResults?.floridaSos?.officers ?? undefined,
      registeredAgent: priorResults?.floridaSos?.registeredAgent ?? undefined,

      // Web search
      socialProfiles: priorResults?.webSearch?.socialProfiles ?? undefined,
      knowledgeGraphDescription: priorResults?.webSearch?.knowledgeGraphDescription ?? undefined,

      // Metadata
      sources,
      confidence,
    };

    const update: Partial<Lead> = { research };

    // Backfill company name if missing
    if (!lead.company && research.companyName) {
      update.company = research.companyName;
    }

    // Detect auto-generated / generic lead names and backfill from enrichment data
    const fullName = `${lead.firstName} ${lead.lastName}`.trim();
    const isGenericName = !fullName
      || /^new business\b/i.test(fullName)
      || /^(lead|contact|unknown|record)\s*#?\d*/i.test(fullName)
      || /^[A-Z]{2,5}\d{4}/.test(fullName)  // e.g., "OCC2026-00019"
      || /^\d+$/.test(fullName);

    if (isGenericName) {
      // Try to get a real name from FL SOS officers or Apollo contact data
      const officers = priorResults?.floridaSos?.officers;
      if (officers && officers.length > 0) {
        const primary = officers[0];
        const nameParts = primary.name.split(/\s+/);
        if (nameParts.length >= 2) {
          update.firstName = nameParts[0];
          update.lastName = nameParts.slice(1).join(' ');
        } else if (nameParts.length === 1) {
          update.firstName = nameParts[0];
        }
      }
    }

    return update;
  },
};
