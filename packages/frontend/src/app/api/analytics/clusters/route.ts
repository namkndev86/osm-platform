import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  
  // Default eps is 0.005 degrees (~550 meters)
  // Default minpts is 2 points to form a cluster
  const eps = parseFloat(searchParams.get('eps') || '0.005');
  const minpts = parseInt(searchParams.get('minpts') || '2', 10);

  try {
    // PostGIS DBSCAN Clustering Query
    // ST_ClusterDBSCAN returns a cluster ID (integer starting at 0) for each row
    // Outliers that do not meet minpts requirements return NULL as cluster_id
    const sql = `
      SELECT 
        id,
        name,
        coalesce(amenity, shop, tourism, 'POI') as category,
        ST_X(geom) as lon,
        ST_Y(geom) as lat,
        ST_ClusterDBSCAN(geom, eps := $1, minpts := $2) OVER () as cluster_id
      FROM osm_pois
      WHERE name IS NOT NULL;
    `;

    const res = await query(sql, [eps, minpts]);
    return NextResponse.json(res.rows);
  } catch (err: any) {
    console.error('POI DBSCAN Clustering API Error:', err);
    return NextResponse.json(
      { error: 'DBSCAN clustering calculation failed', details: err.message },
      { status: 500 }
    );
  }
}
