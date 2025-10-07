'use server';

import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get('address');

  if (!address) {
    return NextResponse.json(
      { error: 'Address is required' },
      { status: 400 }
    );
  }

  const mapboxApiKey = process.env.NEXT_PUBLIC_MAPBOX_API_KEY;
  if (!mapboxApiKey) {
    return NextResponse.json(
        { error: 'Mapbox API key is not configured.' },
        { status: 500 }
    );
  }

  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
    address
  )}.json?access_token=${mapboxApiKey}&limit=1`;

  try {
    const response = await fetch(url);
    const data = await response.json();

    if (data.features && data.features.length > 0) {
      const [lng, lat] = data.features[0].center;
      return NextResponse.json({ lat, lng });
    } else {
      return NextResponse.json(
        { error: 'Could not geocode address.' },
        { status: 404 }
      );
    }
  } catch (error) {
    console.error('Geocoding error:', error);
    return NextResponse.json(
      { error: 'Internal server error during geocoding.' },
      { status: 500 }
    );
  }
}
