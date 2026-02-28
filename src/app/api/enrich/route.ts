import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import type { ProviderResults } from '@/types/enrichment';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MODEL = 'claude-sonnet-4-6';

function buildSynthesisPrompt(providerData: ProviderResults): string {
  const sections: string[] = [];

  if (providerData.googlePlaces) {
    const p = providerData.googlePlaces;
    const parts = [
      p.name ? `Business: ${p.name}` : null,
      p.phone ? `Phone: ${p.phone}` : null,
      p.website ? `Website: ${p.website}` : null,
      p.rating != null ? `Rating: ${p.rating}/5 (${p.reviewCount ?? '?'} reviews)` : null,
      p.category ? `Category: ${p.category}` : null,
      p.hours?.length ? `Hours: ${p.hours.join('; ')}` : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      sections.push(`VERIFIED DATA (from Google Places):\n  ${parts.join('\n  ')}`);
    }
  }

  if (providerData.webSearch) {
    const w = providerData.webSearch;
    const parts = [
      w.knowledgeGraphDescription ? `Knowledge Graph: "${w.knowledgeGraphDescription}"` : null,
      w.socialProfiles && Object.keys(w.socialProfiles).length > 0
        ? `Social: ${Object.entries(w.socialProfiles).map(([k, v]) => `${k}: ${v}`).join(', ')}`
        : null,
      w.snippets?.length ? `Context: ${w.snippets.slice(0, 3).join(' | ')}` : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      sections.push(`WEB SEARCH (from Google/Serper):\n  ${parts.join('\n  ')}`);
    }
  }

  if (providerData.websiteFetch) {
    const text = providerData.websiteFetch.text.slice(0, 2000);
    sections.push(`WEBSITE TEXT (from ${providerData.websiteFetch.url}):\n  ${text}`);
  }

  if (providerData.apollo) {
    const a = providerData.apollo;
    const parts = [
      a.contactTitle ? `Contact Title: ${a.contactTitle}` : null,
      a.contactEmail ? `Email: ${a.contactEmail}` : null,
      a.companySeniority ? `Seniority: ${a.companySeniority}` : null,
      a.industry ? `Industry: ${a.industry}` : null,
      a.employeeCount ? `Employees: ${a.employeeCount}` : null,
      a.companyFunding ? `Funding: ${a.companyFunding}` : null,
      a.companyLinkedIn ? `LinkedIn: ${a.companyLinkedIn}` : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      sections.push(`CONTACT DATA (from Apollo):\n  ${parts.join('\n  ')}`);
    }
  }

  if (providerData.floridaSos) {
    const f = providerData.floridaSos;
    const parts = [
      f.status ? `Status: ${f.status}` : null,
      f.incorporationDate ? `Incorporated: ${f.incorporationDate}` : null,
      f.companyType ? `Type: ${f.companyType}` : null,
      f.officers?.length ? `Officers: ${f.officers.map((o) => `${o.name} (${o.title})`).join(', ')}` : null,
      f.registeredAgent ? `Registered Agent: ${f.registeredAgent}` : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      sections.push(`BUSINESS REGISTRATION (from Florida SOS):\n  ${parts.join('\n  ')}`);
    }
  }

  return sections.join('\n\n');
}

const BASE_PROMPT = `You are a B2B contact enrichment specialist. Your job is to take contact information and any verified data gathered from external sources, then produce rich, actionable intelligence that a field sales rep can use before an in-person visit.

You may receive VERIFIED DATA from real sources (Google Places, web search, Apollo.io, Florida SOS). When verified data is provided, PRIORITIZE it over your own inference. Use it to produce more specific, accurate talking points.

When you have verified data, your talking points should reference it directly — e.g., "They've been in business since 2008 with a 4.3-star Google rating" or "As a Florida LLC with two managing officers, this is likely a family-run operation."

Return ONLY a JSON object with this exact schema (no markdown, no explanation):

{
  "companyName": "The business/company name. Use verified data if available, otherwise infer.",
  "contactTitle": "Role/title of the contact person. Use Apollo data if available.",
  "companyDescription": "1-2 sentence description of what the company does",
  "industry": "Primary industry",
  "estimatedSize": "Estimated company size (e.g., '1-10', '11-50', '51-200')",
  "website": "Company website URL from verified sources or best guess",
  "talkingPoints": ["3-5 specific, actionable talking points referencing real data when available"],
  "insights": "2-3 sentences of additional context — informed by verified data, local market, competitive landscape"
}

Be specific and actionable. Generic advice is useless. Reference real data points when you have them.`;

/** Strip markdown code fences if Claude wraps the JSON. */
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*\n?([\s\S]*?)```/);
  if (fenced) return fenced[1].trim();
  return text.trim();
}

export async function POST(req: NextRequest) {
  try {
    const { lead, providerData } = await req.json();
    if (!lead) {
      return NextResponse.json({ error: 'Missing lead data' }, { status: 400 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'ANTHROPIC_API_KEY not configured' }, { status: 500 });
    }

    const client = new Anthropic({ apiKey });

    // Build lead context
    const leadContext = [
      `Name: ${lead.firstName} ${lead.lastName}`,
      lead.company ? `Company: ${lead.company}` : null,
      lead.email ? `Email: ${lead.email}` : null,
      lead.phone ? `Phone: ${lead.phone}` : null,
      lead.address ? `Address: ${lead.address}` : null,
      lead.city ? `City: ${lead.city}` : null,
      lead.state ? `State: ${lead.state}` : null,
      lead.zip ? `ZIP: ${lead.zip}` : null,
      lead.notes ? `Notes: ${lead.notes}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    // Build enrichment context from provider data
    const enrichmentContext = providerData
      ? buildSynthesisPrompt(providerData as ProviderResults)
      : '';

    const userMessage = enrichmentContext
      ? `Enrich this contact using the VERIFIED DATA provided below. Return ONLY the JSON object.\n\nCONTACT INFO:\n${leadContext}\n\n${enrichmentContext}`
      : `Enrich this contact. Return ONLY the JSON object, no other text.\n\n${leadContext}`;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: BASE_PROMPT,
      messages: [{ role: 'user', content: userMessage }],
    });

    const rawText = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');

    const jsonText = extractJson(rawText);
    const research = JSON.parse(jsonText);

    return NextResponse.json(research);
  } catch (err) {
    let msg = err instanceof Error ? err.message : 'Unknown error';

    if (msg.includes('401') || msg.includes('authentication')) {
      msg = 'ANTHROPIC_API_KEY is invalid or expired. Check your .env.local file.';
    } else if (msg.includes('429') || msg.includes('rate')) {
      msg = 'Anthropic API rate limit hit. Research will retry automatically.';
    } else if (msg.includes('model') || msg.includes('not found')) {
      msg = `Model "${MODEL}" not available on this API key. ${msg}`;
    } else if (msg.includes('JSON')) {
      msg = `Failed to parse Claude response as JSON: ${msg}`;
    }

    console.error('Enrich API error:', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
