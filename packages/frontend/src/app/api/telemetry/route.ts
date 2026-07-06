import { NextResponse } from 'next/server';
import { query } from '@osm-platform/database';

// Global In-Memory Store for active vehicle states
// Maps vehicle_id -> telemetry state details
const fleetCache: Record<string, {
  vehicle_id: string;
  last_seen: string;
  lon: number;
  lat: number;
  snapped_lon: number;
  snapped_lat: number;
  road_name: string;
  geofences: string[];
}> = {};

// GET resolver: Exposes active vehicle telemetry states for client mapping dashboard polling
export async function GET() {
  return NextResponse.json(Object.values(fleetCache));
}

// POST resolver: Receives telemetry pings, executes PostGIS snaps/contains, and raises transition alerts
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { vehicle_id, lon, lat } = body;

    if (!vehicle_id || lon === undefined || lat === undefined) {
      return NextResponse.json(
        { error: 'Parameters vehicle_id, lon, and lat are required' },
        { status: 400 }
      );
    }

    // 1. PostGIS KNN Snapping Query
    // Finds the closest road segment name and computes the mathematically closest coordinate point using ST_ClosestPoint
    const snapSql = `
      SELECT 
        coalesce(name, 'Unnamed Road') as road_name,
        ST_X(ST_ClosestPoint(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326))) as snapped_lon,
        ST_Y(ST_ClosestPoint(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326))) as snapped_lat
      FROM osm_roads
      WHERE geom && ST_Expand(ST_SetSRID(ST_MakePoint($1, $2), 4326), 0.002)
      ORDER BY geom <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)
      LIMIT 1;
    `;

    const snapRes = await query(snapSql, [lon, lat]);
    const snapped = snapRes.rows[0] || { road_name: 'Unknown area', snapped_lon: lon, snapped_lat: lat };

    // 2. PostGIS Containment check
    // Checks which geofences contain the snapped coordinate point
    const fenceSql = `
      SELECT name 
      FROM geofences
      WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326));
    `;

    const fenceRes = await query(fenceSql, [snapped.snapped_lon, snapped.snapped_lat]);
    const currentFences: string[] = fenceRes.rows.map((row: any) => row.name);

    // 3. State Machine Crossing transitions
    // Compare current fences with the last known geofence state list
    const prevState = fleetCache[vehicle_id];
    const prevFences = prevState ? prevState.geofences : [];
    const alerts: string[] = [];

    // Detect ENTERING zones
    for (const name of currentFences) {
      if (!prevFences.includes(name)) {
        alerts.push(`[ENTER] Vehicle ${vehicle_id} entered zone: ${name}`);
      }
    }

    // Detect EXITING zones
    for (const name of prevFences) {
      if (!currentFences.includes(name)) {
        alerts.push(`[EXIT] Vehicle ${vehicle_id} exited zone: ${name}`);
      }
    }

    // 4. Update the memory cache
    const updatedState = {
      vehicle_id,
      last_seen: new Date().toISOString(),
      lon,
      lat,
      snapped_lon: snapped.snapped_lon,
      snapped_lat: snapped.snapped_lat,
      road_name: snapped.road_name,
      geofences: currentFences
    };

    fleetCache[vehicle_id] = updatedState;

    if (alerts.length > 0) {
      console.log(`[TELEMETRY ALERT]`, alerts);
    }

    return NextResponse.json({
      status: 'success',
      snapped,
      active_geofences: currentFences,
      alerts
    });
  } catch (err: any) {
    console.error('Telemetry ingest API failure:', err);
    return NextResponse.json(
      { error: 'Telemetry ingestion query execution failed', details: err.message },
      { status: 500 }
    );
  }
}
