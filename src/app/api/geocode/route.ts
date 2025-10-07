'use server';

import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get('address');

  if (!address) {
    console.error('Geocoding API Error: Address parameter is missing.');
    return NextResponse.json(
      { error: 'Address is required' },
      { status: 400 }
    );
  }

  const mapboxApiKey = process.env.MAPBOX_SECRET_KEY;
  if (!mapboxApiKey) {
    console.error('Geocoding API Error: Mapbox secret API key is not configured.');
    return NextResponse.json(
        { error: 'Mapbox secret API key is not configured.' },
        { status: 500 }
    );
  }

  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
    address
  )}.json?access_token=${mapboxApiKey}&limit=1`;
  
  console.log(`Geocoding request sent to Mapbox for address: "${address}"`);

  try {
    const response = await fetch(url);
    const data = await response.json();

    if (data.features && data.features.length > 0) {
      const [lng, lat] = data.features[0].center;
      console.log(`Geocoding successful for "${address}":`, { lat, lng });
      return NextResponse.json({ lat, lng });
    } else {
      console.warn(`Geocoding Warning: Could not find coordinates for address: "${address}". Mapbox response:`, data);
      return NextResponse.json(
        { error: 'Could not geocode address. Please try a different address.' },
        { status: 404 }
      );
    }
  } catch (error) {
    console.error('Geocoding API Error: An unexpected error occurred while fetching from Mapbox.', error);
    return NextResponse.json(
      { error: 'Internal server error during geocoding.' },
      { status: 500 }
    );
  }
}
