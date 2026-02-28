import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';

const SUNBIZ_SEARCH = 'https://search.sunbiz.org/Inquiry/CorporationSearch/SearchByName';

export async function POST(req: NextRequest) {
  try {
    const { company } = await req.json();
    if (!company) return NextResponse.json({ error: 'Missing company name' }, { status: 400 });

    // Step 1: Search by entity name
    const searchUrl = `${SUNBIZ_SEARCH}?searchNameOrder=${encodeURIComponent(company)}&searchTerm=${encodeURIComponent(company)}&listNameOrder=${encodeURIComponent(company)}`;
    const searchRes = await fetch(searchUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; B2BLeadGen/1.0)' },
    });

    if (!searchRes.ok) {
      return NextResponse.json({ error: `Sunbiz search failed: HTTP ${searchRes.status}` }, { status: searchRes.status });
    }

    const searchHtml = await searchRes.text();

    // Parse search results — look for first matching row
    // Each result row has a link to the detail page
    const linkMatch = searchHtml.match(/href="(\/Inquiry\/CorporationSearch\/SearchResultDetail\?[^"]+)"/);
    if (!linkMatch) {
      return NextResponse.json({ error: 'No matching businesses found on Sunbiz' }, { status: 404 });
    }

    // Step 2: Fetch detail page
    const detailUrl = `https://search.sunbiz.org${linkMatch[1]}`;
    const detailRes = await fetch(detailUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; B2BLeadGen/1.0)' },
    });

    if (!detailRes.ok) {
      return NextResponse.json({ error: `Sunbiz detail failed: HTTP ${detailRes.status}` }, { status: detailRes.status });
    }

    const detailHtml = await detailRes.text();

    // Extract fields from the detail page HTML
    const extract = (label: string): string | null => {
      const regex = new RegExp(label + '\\s*</label>\\s*<[^>]*>\\s*([^<]+)', 'i');
      const m = detailHtml.match(regex);
      return m ? m[1].trim() : null;
    };

    // Extract status
    const statusMatch = detailHtml.match(/Status\s*<\/label>\s*<[^>]*>\s*([^<]+)/i)
      || detailHtml.match(/Status[^<]*<[^>]*>([^<]*(?:Active|Inactive|Dissolved)[^<]*)/i);
    const status = statusMatch ? statusMatch[1].trim() : null;

    // Extract filing date
    const filingMatch = detailHtml.match(/Filing Date\s*<\/label>\s*<[^>]*>\s*([^<]+)/i)
      || detailHtml.match(/Date Filed\s*<\/label>\s*<[^>]*>\s*([^<]+)/i);
    const incorporationDate = filingMatch ? filingMatch[1].trim() : null;

    // Extract entity type
    const typeMatch = detailHtml.match(/Filing Information[\s\S]*?<[^>]*>\s*(Florida\s+\w[\w\s]*(?:Corporation|LLC|Company|Partnership)[^<]*)/i);
    const companyType = typeMatch ? typeMatch[1].trim() : extract('Entity Type');

    // Extract registered agent
    const agentMatch = detailHtml.match(/Registered Agent[\s\S]*?<[^>]*>\s*([^<]+)/i);
    const registeredAgent = agentMatch ? agentMatch[1].trim() : null;

    // Extract officers
    const officers: Array<{ name: string; title: string }> = [];
    const officerSection = detailHtml.match(/Officer\/Director Detail[\s\S]*?(?=<div class|$)/i);
    if (officerSection) {
      const officerRegex = /Title\s*<\/[^>]+>\s*<[^>]*>\s*([^<]+)[\s\S]*?<[^>]*>\s*([A-Z][^<]+)/gi;
      let om;
      while ((om = officerRegex.exec(officerSection[0])) !== null) {
        officers.push({ title: om[1].trim(), name: om[2].trim() });
      }
    }

    return NextResponse.json({
      status,
      incorporationDate,
      companyType,
      registeredAgent,
      officers: officers.length > 0 ? officers : null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
