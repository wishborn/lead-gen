import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { query } = await req.json();
    const apiKey = process.env.SERPER_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'SERPER_API_KEY not configured' }, { status: 500 });
    if (!query) return NextResponse.json({ error: 'Missing query' }, { status: 400 });

    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': apiKey,
      },
      body: JSON.stringify({ q: query, num: 5 }),
    });

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ error: `Serper search failed: ${err}` }, { status: res.status });
    }

    const data = await res.json();

    // Extract useful data
    const organic = (data.organic || []).slice(0, 5).map((r: Record<string, unknown>) => ({
      title: r.title,
      link: r.link,
      snippet: r.snippet,
    }));

    const kg = data.knowledgeGraph || null;
    const knowledgeGraph = kg ? {
      title: kg.title,
      description: kg.description,
      website: kg.website,
      attributes: kg.attributes || {},
    } : null;

    // Extract social profiles from knowledge graph
    const socialProfiles: Record<string, string> = {};
    if (kg?.attributes) {
      for (const [key, val] of Object.entries(kg.attributes as Record<string, string>)) {
        const lk = key.toLowerCase();
        if (lk.includes('twitter') || lk.includes('facebook') || lk.includes('linkedin') || lk.includes('instagram') || lk.includes('youtube')) {
          socialProfiles[lk.replace(/\s+/g, '_')] = val;
        }
      }
    }

    // Try to find website from organic results
    let website: string | null = null;
    if (kg?.website) {
      website = kg.website;
    } else if (organic.length > 0) {
      website = organic[0].link;
    }

    return NextResponse.json({
      organic,
      knowledgeGraph,
      socialProfiles,
      website,
      snippets: organic.map((r: { snippet?: string }) => r.snippet).filter(Boolean),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
