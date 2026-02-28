import type { Lead } from './lead';

export type EnrichmentType =
  | 'geocode'
  | 'google-places'
  | 'web-search'
  | 'website-fetch'
  | 'apollo'
  | 'florida-sos'
  | 'synthesis'
  // reserved for future
  | 'company'
  | 'email'
  | 'phone';

export type EnrichmentStatus = 'pending' | 'processing' | 'complete' | 'failed' | 'skipped';

export interface EnrichmentTask {
  id: string;
  leadId: string;
  type: EnrichmentType;
  status: EnrichmentStatus;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  lastAttemptAt: string | null;
  error: string | null;
  result: Partial<Lead> | null;
  dependsOn?: string[]; // task IDs that must complete first
}

/** Data gathered by all providers for a single lead, passed to synthesis. */
export interface ProviderResults {
  geocode?: { lat: number; lng: number };
  googlePlaces?: {
    placeId: string;
    name: string;
    phone?: string;
    website?: string;
    rating?: number;
    reviewCount?: number;
    hours?: string[];
    category?: string;
  };
  webSearch?: {
    website?: string;
    knowledgeGraphDescription?: string;
    socialProfiles?: Record<string, string>;
    snippets?: string[];
  };
  websiteFetch?: {
    text: string;
    url: string;
  };
  apollo?: {
    contactTitle?: string;
    contactEmail?: string;
    contactLinkedIn?: string;
    companySeniority?: string;
    companyLinkedIn?: string;
    industry?: string;
    employeeCount?: string;
    companyFunding?: string;
  };
  floridaSos?: {
    status: string;
    incorporationDate?: string;
    companyType?: string;
    officers?: Array<{ name: string; title: string }>;
    registeredAgent?: string;
  };
}

export interface EnrichmentProvider {
  type: EnrichmentType;
  requiredFields: (keyof Lead)[];
  /** If true, provider may be skipped based on lead data (e.g. FL SOS only for FL). */
  conditional?: boolean;
  execute(lead: Lead, priorResults?: ProviderResults): Promise<Partial<Lead>>;
}
