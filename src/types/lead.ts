export interface LeadResearch {
  companyName: string;
  contactTitle: string;
  companyDescription: string;
  industry: string;
  estimatedSize: string;
  website: string;
  talkingPoints: string[];
  insights: string;
  researchedAt: string;

  // Google Places
  googlePlaceId?: string;
  verifiedPhone?: string;
  verifiedWebsite?: string;
  googleRating?: number;
  googleReviewCount?: number;
  businessHours?: string[];
  businessCategory?: string;

  // Apollo.io
  contactEmail?: string;
  contactLinkedIn?: string;
  companyLinkedIn?: string;
  companyFunding?: string;
  companySeniority?: string;

  // Florida SOS
  incorporationDate?: string;
  businessStatus?: string;
  companyType?: string;
  officers?: Array<{ name: string; title: string }>;
  registeredAgent?: string;

  // Web search
  socialProfiles?: Record<string, string>;
  knowledgeGraphDescription?: string;

  // Enrichment metadata
  sources: string[];
  confidence: 'high' | 'medium' | 'low';
}

export interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  lat: number | null;
  lng: number | null;
  status: 'new' | 'contacted' | 'qualified' | 'converted' | 'lost';
  score: number;
  sourceFile: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  enrichmentStatus?: 'pending' | 'enriching' | 'complete' | 'failed' | null;
  research?: LeadResearch | null;
}

export type LeadStatus = Lead['status'];

export type CreateLeadInput = Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>;

export type UpdateLeadInput = Partial<Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>>;
