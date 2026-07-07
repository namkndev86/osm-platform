import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

const OSRM_URL = 'http://localhost:5000';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const lonStr = searchParams.get('lon');
    const latStr = searchParams.get('lat');
    const durationStr = searchParams.get('duration'); // in seconds

    if (!lonStr || !latStr || !durationStr) {
      return NextResponse.json(
        { error: 'Parameters lon, lat, and duration are required' },
        { status: 400 }
      );
    }

    const startLon = parseFloat(lonStr);
    const startLat = parseFloat(latStr);
    const maxDuration = parseInt(durationStr);

    // 1. Generate radial candidate destination grid coordinates
    // 36 bearings (every 10 degrees) at 3 progressive radii rings
    const bearings = 36;
    const radii = [0.006, 0.012, 0.020]; // Approx 600m, 1.2km, 2km offsets in degrees
    const candidates: [number, number][] = [];

    for (let b = 0; b < bearings; b++) {
      const angle = (b * 10 * Math.PI) / 180;
      for (const r of radii) {
        const destLon = startLon + r * Math.sin(angle);
        const destLat = startLat + r * Math.cos(angle);
        candidates.push([destLon, destLat]);
      }
    }

    // 2. Query OSRM Table API
    // Coordinates format: source;dest1;dest2;...
    const coordsQuery = [[startLon, startLat], ...candidates]
      .map(([lon, lat]) => `${lon},${lat}`)
      .join(';');

    const tableUrl = `${OSRM_URL}/table/v1/driving/${coordsQuery}?sources=0`;
    const res = await fetch(tableUrl);
    const data: any = await res.json();

    if (!data.durations || data.durations.length === 0) {
      throw new Error('OSRM Table query failed to calculate distance matrix');
    }

    const durations = data.durations[0]; // Duration from source 0 to all destinations

    // 3. Filter reachable point coordinates
    const reachablePoints: [number, number][] = [[startLon, startLat]]; // Always include center

    for (let i = 1; i < durations.length; i++) {
      const duration = durations[i];
      if (duration !== null && duration <= maxDuration) {
        reachablePoints.push(candidates[i - 1]);
      }
    }

    // Failsafe: if too few points are reachable, project a small circle
    if (reachablePoints.length < 3) {
      const fallbackSql = `
        SELECT ST_AsGeoJSON(ST_Buffer(ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)::geometry) as geojson;
      `;
      const fallbackRes = await query(fallbackSql, [startLon, startLat, maxDuration * 2]); // roughly 2m per second walking/driving
      const fallbackGeojson = JSON.parse(fallbackRes.rows[0].geojson);
      return NextResponse.json(fallbackGeojson);
    }

    // 4. PostGIS Concave Hull Compilation
    // Group reachable points into a MULTIPOINT geometry and wrap with ST_ConcaveHull
    const multipointWkt = `MULTIPOINT(${reachablePoints.map(([lon, lat]) => `${lon} ${lat}`).join(',')})`;

    const hullSql = `
      SELECT ST_AsGeoJSON(
        ST_Buffer(
          ST_ConcaveHull(
            ST_GeomFromText($1, 4326),
            0.75,
            false
          ),
          0.0003 -- Buffer slightly to smoothen boundary edges (~30 meters)
        )
      ) as geojson;
    `;

    const hullRes = await query(hullSql, [multipointWkt]);
    const isochroneGeojson = JSON.parse(hullRes.rows[0].geojson);

    return NextResponse.json(isochroneGeojson);
  } catch (err: any) {
    console.error('Isochrone calculations API failure:', err);
    return NextResponse.json(
      { error: 'Isochrone query execution failed', details: err.message },
      { status: 500 }
    );
  }
}
