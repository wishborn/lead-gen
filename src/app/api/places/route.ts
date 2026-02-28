import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { address, company, city, state, zip } = await req.json();
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'GOOGLE_PLACES_API_KEY not configured' }, { status: 500 });

    // Step 1: Text Search to find the place
    const query = [company, address, city, state, zip].filter(Boolean).join(', ');
    const searchRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
      },
      body: JSON.stringify({ textQuery: query, maxResultCount: 1 }),
    });
    if (!searchRes.ok) {
      const err = await searchRes.text();
      return NextResponse.json({ error: `Places search failed: ${err}` }, { status: searchRes.status });
    }
    const searchData = await searchRes.json();
    const place = searchData.places?.[0];
    if (!place) return NextResponse.json({ error: 'No places found' }, { status: 404 });

    // Step 2: Place Details
    const detailRes = await fetch(`https://places.googleapis.com/v1/places/${place.id}`, {
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'id,displayName,nationalPhoneNumber,websiteUri,rating,userRatingCount,currentOpeningHours.weekdayDescriptions,primaryType',
      },
    });
    if (!detailRes.ok) {
      // Return search result even if details fail
      return NextResponse.json({ placeId: place.id, name: place.displayName?.text || '' });
    }
    const detail = await detailRes.json();

    return NextResponse.json({
      placeId: detail.id,
      name: detail.displayName?.text || '',
      phone: detail.nationalPhoneNumber || null,
      website: detail.websiteUri || null,
      rating: detail.rating ?? null,
      reviewCount: detail.userRatingCount ?? null,
      hours: detail.currentOpeningHours?.weekdayDescriptions || null,
      category: detail.primaryType || null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
