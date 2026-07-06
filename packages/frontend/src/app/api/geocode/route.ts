import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');

  if (!q || q.trim() === '') {
    return NextResponse.json({ error: 'Query parameter q is required' }, { status: 400 });
  }

  try {
    const cleanQuery = q.trim();
    const fuzzyPattern = `%${cleanQuery}%`;

    // Hybrid SQL Query combining Trigram similarity (%) and ILIKE patterns
    // Uses ST_Centroid on roads to return a single coordinate point for navigation
    const sql = `
      SELECT 
        name,
        'POI' as type,
        coalesce(amenity, shop, tourism, 'amenity') as detail,
        ST_X(geom) as lon,
        ST_Y(geom) as lat,
        similarity(name, $1) as score
      FROM osm_pois
      WHERE name % $1 OR name ILIKE $2
      
      UNION ALL
      
      SELECT 
        name,
        'Road' as type,
        highway as detail,
        ST_X(ST_Centroid(geom)) as lon,
        ST_Y(ST_Centroid(geom)) as lat,
        similarity(name, $1) as score
      FROM osm_roads
      WHERE name % $1 OR name ILIKE $2
      
      ORDER BY score DESC, name
      LIMIT 10;
    `;

    const res = await query(sql, [cleanQuery, fuzzyPattern]);
    return NextResponse.json(res.rows);
  } catch (err: any) {
    console.error('Geocoding search error:', err);
    return NextResponse.json(
      { error: 'Internal database search query failed', details: err.message },
      { status: 500 }
    );
  }
}
