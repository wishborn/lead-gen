import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';

const APOLLO_BASE = 'https://api.apollo.io';

export async function POST(req: NextRequest) {
  try {
    const { firstName, lastName, company, domain, city, state } = await req.json();
    const apiKey = process.env.APOLLO_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'APOLLO_API_KEY not configured' }, { status: 500 });

    const result: Record<string, unknown> = {};

    // Step 1: Person Match (if we have a name)
    if (firstName || lastName) {
      try {
        const personRes = await fetch(`${APOLLO_BASE}/api/v1/people/match`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Api-Key': apiKey,
          },
          body: JSON.stringify({
            first_name: firstName || undefined,
            last_name: lastName || undefined,
            organization_name: company || undefined,
            domain: domain || undefined,
            city: city || undefined,
            state: state || undefined,
          }),
        });
        if (personRes.ok) {
          const personData = await personRes.json();
          const person = personData.person;
          if (person) {
            result.contactTitle = person.title || null;
            result.contactEmail = person.email || null;
            result.contactLinkedIn = person.linkedin_url || null;
            result.companySeniority = person.seniority || null;
          }
        }
      } catch {
        // Person match failed — continue with org enrichment
      }
    }

    // Step 2: Organization Enrich (if we have a domain)
    if (domain || company) {
      try {
        const params = new URLSearchParams();
        if (domain) params.set('domain', domain);
        else if (company) params.set('name', company);

        const orgRes = await fetch(`${APOLLO_BASE}/api/v1/organizations/enrich?${params}`, {
          headers: { 'X-Api-Key': apiKey },
        });
        if (orgRes.ok) {
          const orgData = await orgRes.json();
          const org = orgData.organization;
          if (org) {
            result.industry = org.industry || null;
            result.employeeCount = org.estimated_num_employees?.toString() || null;
            result.companyLinkedIn = org.linkedin_url || null;
            result.companyFunding = org.total_funding ? `$${(org.total_funding / 1_000_000).toFixed(1)}M` : null;
          }
        }
      } catch {
        // Org enrich failed — return what we have
      }
    }

    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
