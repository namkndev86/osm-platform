import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lonStr = searchParams.get('lon');
  const latStr = searchParams.get('lat');

  if (!lonStr || !latStr) {
    return NextResponse.json(
      { error: 'Query parameters lon and lat are required' },
      { status: 400 }
    );
  }

  const lon = parseFloat(lonStr);
  const lat = parseFloat(latStr);

  try {
    // PostGIS Point-in-Polygon query
    // ST_Contains evaluates if the polygon geometry contains the coordinate point
    // Uses the idx_geofences_geom GiST spatial index automatically
    const sql = `
      SELECT 
        id,
        name,
        tags
      FROM geofences
      WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326));
    `;

    const res = await query(sql, [lon, lat]);
    return NextResponse.json(res.rows);
  } catch (err: any) {
    console.error('Geofence containment check error:', err);
    return NextResponse.json(
      { error: 'Geofence spatial containment query failed', details: err.message },
      { status: 500 }
    );
  }
}
