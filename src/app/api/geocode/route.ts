import { NextRequest, NextResponse } from 'next/server';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q');
  if (!q) {
    return NextResponse.json({ error: 'Missing q parameter' }, { status: 400 });
  }

  const url = `${NOMINATIM_URL}?${new URLSearchParams({
    q,
    format: 'json',
    limit: '1',
    countrycodes: 'us',
  })}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'B2BLeadGen/0.1 (b2b-lead-gen-app)',
        Accept: 'application/json',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error(`Nominatim ${res.status}: ${text.slice(0, 200)}`);
      return NextResponse.json(
        { error: `Nominatim returned ${res.status}` },
        { status: 502 },
      );
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown fetch error';
    console.error('Geocode fetch failed:', msg);
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
