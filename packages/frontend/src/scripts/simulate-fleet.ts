
const OSRM_URL = 'http://localhost:5000';
const VEHICLE_ID = 'delivery_truck_01';

// Route coordinates in Vaduz, Liechtenstein
const START = [9.521, 47.161];
const END = [9.528, 47.165];

async function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startSimulation() {
  console.log('==========================================================');
  console.log(' Starting Real-Time Fleet Telemetry Simulator             ');
  console.log('==========================================================');

  // 1. Fetch driving route from OSRM container
  const osrmQuery = `${OSRM_URL}/route/v1/driving/${START[0]},${START[1]};${END[0]},${END[1]}?geometries=geojson&overview=full`;
  console.log(`[SIM] Querying path from OSRM: ${osrmQuery}`);
  
  let coordinates: [number, number][] = [];
  try {
    const res = await fetch(osrmQuery);
    const data: any = await res.json();
    if (!data.routes || data.routes.length === 0) {
      throw new Error('No routes returned from OSRM server.');
    }
    coordinates = data.routes[0].geometry.coordinates;
    console.log(`[SIM] Successfully retrieved OSRM path with ${coordinates.length} waypoints.`);
  } catch (err: any) {
    console.error(`[SIM] Error fetching route from OSRM:`, err.message);
    console.log(`[SIM] Falling back to static linear coordinates...`);
    // Fallback static coordinate nodes line
    coordinates = [
      [9.521, 47.161],
      [9.523, 47.162],
      [9.525, 47.163],
      [9.527, 47.164],
      [9.528, 47.165]
    ];
  }

  // 2. Identify active Next.js API port (3000 or 3001)
  let activeApiUrl = 'http://localhost:3000/api/telemetry';
  try {
    const checkRes = await fetch('http://localhost:3001/api/telemetry').catch(() => null);
    if (checkRes) {
      activeApiUrl = 'http://localhost:3001/api/telemetry';
    }
  } catch (e) {}
  console.log(`[SIM] Telemetry target API: ${activeApiUrl}`);

  // 3. Simulating movement along OSRM path waypoints
  for (let i = 0; i < coordinates.length; i++) {
    const [lon, lat] = coordinates[i];

    // Inject GPS drift jitter (~5 meters variation)
    const driftLon = lon + (Math.random() - 0.5) * 0.00008;
    const driftLat = lat + (Math.random() - 0.5) * 0.00008;

    const payload = {
      vehicle_id: VEHICLE_ID,
      lon: driftLon,
      lat: driftLat
    };

    console.log(`[SIM] [Ping ${i + 1}/${coordinates.length}] Vehicle: ${VEHICLE_ID} | Pos: [${driftLon.toFixed(6)}, ${driftLat.toFixed(6)}]`);

    try {
      const response = await fetch(activeApiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'accept': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const resData: any = await response.json();
      if (resData.snapped) {
        console.log(`      -> Snapped Road: "${resData.snapped.road_name}" | Pos: [${resData.snapped.snapped_lon.toFixed(6)}, ${resData.snapped.snapped_lat.toFixed(6)}]`);
      }
      if (resData.active_geofences && resData.active_geofences.length > 0) {
        console.log(`      -> Current Geofences:`, resData.active_geofences);
      }
      if (resData.alerts && resData.alerts.length > 0) {
        resData.alerts.forEach((alert: string) => {
          console.log(`      📣 ALERT: ${alert}`);
        });
      }
    } catch (err: any) {
      console.error(`      [SIM] Telemetry post failed:`, err.message);
    }

    // Wait 2 seconds between GPS coordinate pings
    await delay(2000);
  }

  console.log('==========================================================');
  console.log(' Simulator Finished Driving Route                         ');
  console.log('==========================================================');
}

startSimulation().catch((err) => {
  console.error('[SIM] Simulation crashed:', err);
});
