import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { coordinates } = body; // Array of points: [[lon, lat], ...]

    if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 2) {
      return NextResponse.json(
        { error: 'Parameters coordinates (array of at least 2 points) is required' },
        { status: 400 }
      );
    }

    // Format OSRM Match request coords path: lon1,lat1;lon2,lat2;...
    const coordsPath = coordinates.map(([lon, lat]) => `${lon},${lat}`).join(';');
    
    // Call OSRM Match API to snap drifting telemetry positions onto road networks
    const osrmUrl = `http://localhost:5000/match/v1/driving/${coordsPath}?geometries=geojson&overview=full`;
    const res = await fetch(osrmUrl);
    const data = await res.json();

    if (data.code !== 'Ok') {
      return NextResponse.json(
        { error: 'OSRM Map Matching failed to solve snapped geometry path', details: data },
        { status: 500 }
      );
    }

    // Match API returns matching sequences representing snapped segment paths
    const snappedGeometry = data.matchings[0].geometry;

    return NextResponse.json({
      status: 'success',
      snapped_geometry: snappedGeometry
    });
  } catch (err: any) {
    console.error('OSRM Map Snapping API failure:', err);
    return NextResponse.json(
      { error: 'Map snapping execution failed', details: err.message },
      { status: 500 }
    );
  }
}
