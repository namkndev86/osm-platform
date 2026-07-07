import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const precisionStr = searchParams.get('precision') || '6';
    const precision = parseInt(precisionStr);

    if (isNaN(precision) || precision < 5 || precision > 7) {
      return NextResponse.json(
        { error: 'Parameter precision must be a number between 5 and 7' },
        { status: 400 }
      );
    }

    // 1. PostGIS Spatial Aggregation query
    // - ST_GeoHash groups points into hierarchical geohash cells
    // - ST_GeomFromGeoHash rebuilds geohash bounding box polygons
    const sql = `
      SELECT 
        ST_GeoHash(geom, $1) as geohash,
        count(*)::integer as count,
        ST_AsGeoJSON(ST_GeomFromGeoHash(ST_GeoHash(geom, $1))) as bbox
      FROM osm_pois
      WHERE geom IS NOT NULL
      GROUP BY geohash;
    `;

    const res = await query(sql, [precision]);

    // 2. Format database records into a standard GeoJSON FeatureCollection
    const features = res.rows.map((row: any) => ({
      type: 'Feature',
      geometry: JSON.parse(row.bbox),
      properties: {
        geohash: row.geohash,
        count: row.count
      }
    }));

    return NextResponse.json({
      type: 'FeatureCollection',
      features
    });
  } catch (err: any) {
    console.error('Geohash grid API failure:', err);
    return NextResponse.json(
      { error: 'Geohash spatial grouping failed', details: err.message },
      { status: 500 }
    );
  }
}
