import { NextResponse } from 'next/server';
import { createClient } from 'redis';
import { query } from '@osm-platform/database';

let redisClient: any = null;

async function getRedisClient() {
  if (redisClient && redisClient.isOpen) {
    return redisClient;
  }
  
  redisClient = createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379'
  });
  
  redisClient.on('error', (err: any) => console.error('Redis Client Error:', err));
  await redisClient.connect();
  return redisClient;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { vehicle_id, lon, lat, radius_meters } = body;

    if (!vehicle_id || lon === undefined || lat === undefined) {
      return NextResponse.json(
        { error: 'Parameters vehicle_id, lon, and lat are required' },
        { status: 400 }
      );
    }

    const client = await getRedisClient();
    const searchRadius = parseFloat(radius_meters) || 300;

    // 1. Seed POIs from PostGIS database to Redis if locations set is empty
    const seededCount = await client.zCard('pois:locations');
    if (seededCount === 0) {
      console.log('Seeding PostGIS POIs to Redis memory cache...');
      const poisRes = await query(`
        SELECT name, ST_X(geom) as lon, ST_Y(geom) as lat 
        FROM osm_pois 
        WHERE geom IS NOT NULL 
        LIMIT 1000
      `);
      
      const seedPromises = poisRes.rows.map((row: any) => {
        const name = row.name || `POI_${Math.random().toString(36).substr(2, 5)}`;
        return client.geoAdd('pois:locations', {
          longitude: parseFloat(row.lon),
          latitude: parseFloat(row.lat),
          member: name
        });
      });
      await Promise.all(seedPromises);
      console.log(`Seeded ${poisRes.rows.length} POIs into Redis pois:locations.`);
    }

    // 2. Log moving vehicle position in Redis
    await client.geoAdd('vehicles:locations', {
      longitude: parseFloat(lon),
      latitude: parseFloat(lat),
      member: vehicle_id
    });

    // 3. Query in-memory nearby POIs using Redis GEOSEARCH
    const nearbyPois = await client.geoSearch(
      'pois:locations',
      { longitude: parseFloat(lon), latitude: parseFloat(lat) },
      { radius: searchRadius, unit: 'm' },
      ['WITHDIST', 'WITHCOORD']
    );

    const results = nearbyPois.map((item: any) => ({
      name: item.member,
      distance: Math.round(item.distance),
      coordinates: [item.coordinates.longitude, item.coordinates.latitude]
    }));

    return NextResponse.json({
      status: 'success',
      vehicle_id,
      radius_meters: searchRadius,
      nearby: results
    });
  } catch (err: any) {
    console.error('Redis Geospatial Proximity search failure:', err);
    return NextResponse.json(
      { error: 'Redis proximity query failed', details: err.message },
      { status: 500 }
    );
  }
}
