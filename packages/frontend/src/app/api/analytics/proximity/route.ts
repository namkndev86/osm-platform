import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { coordinates, buffer } = body; // coordinates: [[lon, lat], ...], buffer: meters

    if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 2) {
      return NextResponse.json(
        { error: 'Parameters coordinates (array of at least 2 points) and buffer are required' },
        { status: 400 }
      );
    }

    const bufferMeters = parseFloat(buffer) || 100;

    // 1. Construct LineString WKT representation
    const wktPoints = coordinates.map(([lon, lat]) => `${lon} ${lat}`).join(',');
    const lineWkt = `LINESTRING(${wktPoints})`;

    // 2. Query PostGIS corridor buffer geometry for visual mapping
    const bufferSql = `
      SELECT ST_AsGeoJSON(
        ST_Buffer(
          ST_GeomFromText($1, 4326)::geography,
          $2
        )::geometry
      ) as corridor;
    `;
    const bufferRes = await query(bufferSql, [lineWkt, bufferMeters]);
    const corridorGeojson = JSON.parse(bufferRes.rows[0].corridor);

    // 3. Query POIs flanking the route using optimized ST_DWithin
    const poisSql = `
      SELECT 
        osm_id,
        coalesce(name, 'POI') as name,
        coalesce(amenity, shop, tourism, 'amenity') as category,
        ST_X(geom) as lon,
        ST_Y(geom) as lat,
        round(ST_Distance(geom::geography, ST_GeomFromText($1, 4326)::geography)::numeric, 1) as distance
      FROM osm_pois
      WHERE ST_DWithin(
        geom::geography,
        ST_GeomFromText($1, 4326)::geography,
        $2
      )
      ORDER BY distance ASC
      LIMIT 100;
    `;
    const poisRes = await query(poisSql, [lineWkt, bufferMeters]);
    const pois = poisRes.rows;

    return NextResponse.json({
      status: 'success',
      corridor: corridorGeojson,
      pois
    });
  } catch (err: any) {
    console.error('Proximity analytics API failure:', err);
    return NextResponse.json(
      { error: 'Proximity corridor query execution failed', details: err.message },
      { status: 500 }
    );
  }
}
