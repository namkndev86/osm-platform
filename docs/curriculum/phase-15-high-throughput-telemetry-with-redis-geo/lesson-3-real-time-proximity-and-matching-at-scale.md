# Phase 15: High-Throughput Telemetry with Redis Geo
## Lesson 15.3: Real-Time Proximity & Matching at Scale

---

### 1. Concept

**Geospatial Matchmaking** pairs dynamic coordinate assets (e.g. searching riders) with nearby service nodes (e.g. active drivers) based on distance and routing thresholds. Running matchmaking queries at high scales requires in-memory spatial index partitioning, caching pipelines, and distance filters.

---

### 2. Architecture

The following diagram maps the matchmaking and proximity alert pipeline:

```
                            Rider Request Coordinate
                                       |
                                       v
                         [Redis GEOSEARCH Range Scan]
                     * Fetch nearest driver candidates
                                       |
                                       v
                        [Query Routing Matrix (OSRM)]
                     * Calculate actual travel time ETAs
                                       |
                                       v
                          Sort Drivers by Travel Time
                                       |
                                       v
                           Assign Match to Rider
```

---

### 3. Real World Example

In a **Ride-Hailing Matchmaking Engine**:
*   A passenger requests a ride. The matching service must assign the order to the closest driver.
*   **Without Caching**: The engine queries all drivers, calculating street route ETAs for each. This is slow and doesn't scale.
*   **With Caching**: The engine queries Redis using `GEOSEARCH` to find drivers within a 3-kilometer radius. It then queries the OSRM travel matrix for only those 5 candidate drivers, assigning the ride to the driver with the lowest ETA.

---

### 4. Why It Exists

*   **OSRM matrix constraints**: Querying route ETAs for all drivers in a city is slow. We use Redis geospatial range searches to narrow down driver candidates first, before querying the OSRM matrix.
*   **Preventing race conditions**: When multiple riders search for drivers concurrently, drivers must not be assigned to multiple orders. Using Redis transaction locks ensures matching is coordinated.

---

### 5. How It Works

#### Matchmaking Pipeline
1.  **Filter by Radius**: Query Redis to locate driver coordinates within a target radius (e.g. 3 km) using `GEOSEARCH`.
2.  **Filter by State**: Filter out drivers who are already busy or offline.
3.  **Resolve ETAs**: Query the routing engine (OSRM) to calculate street travel times for the remaining driver candidates.
4.  **Assign Match**: Assign the order to the driver with the lowest ETA, locking their state in Redis to prevent double assignments.

---

### 6. Code Example

Here is a TypeScript implementation of a ride-hailing matchmaking algorithm:

```typescript
import { createClient } from 'redis';

interface DriverMatch {
  driver_id: string;
  distance: number;
  eta_seconds: number;
}

export async function matchRiderToDriver(
  riderLon: number,
  riderLat: number,
  searchRadiusMeters: number = 3000
): Promise<DriverMatch | null> {
  const redis = createClient();
  await redis.connect();

  // 1. Query Redis to find active drivers within radius
  const nearbyDrivers = await redis.geoSearch(
    'drivers:locations',
    { longitude: riderLon, latitude: riderLat },
    { radius: searchRadiusMeters, unit: 'm' },
    ['WITHDIST']
  );

  if (nearbyDrivers.length === 0) {
    await redis.disconnect();
    return null;
  }

  // 2. Filter out busy drivers using Redis transaction checks
  const candidates: string[] = [];
  for (const driver of nearbyDrivers) {
    const isBusy = await redis.get(`driver:${driver.member}:status`);
    if (isBusy !== 'busy') {
      candidates.push(driver.member);
    }
  }

  if (candidates.length === 0) {
    await redis.disconnect();
    return null;
  }

  // 3. Query OSRM travel matrix for candidate drivers
  // In production, we construct a table matrix call to resolve ETAs
  // e.g. fetch(`http://localhost:5000/table/v1/driving/${driverCoords};${riderCoords}`)
  
  const matches: DriverMatch[] = nearbyDrivers
    .filter((d) => candidates.includes(d.member))
    .map((d) => ({
      driver_id: d.member,
      distance: Math.round(d.distance),
      eta_seconds: Math.round(d.distance / 10) // Mock travel speed (10 m/s)
    }))
    .sort((a, b) => a.eta_seconds - b.eta_seconds);

  // 4. Lock matched driver to prevent double booking
  const matchedDriver = matches[0];
  await redis.set(`driver:${matchedDriver.driver_id}:status`, 'busy', { EX: 30 }); // 30s lock

  await redis.disconnect();
  return matchedDriver;
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── app/
            └── api/
                └── telemetry/
                    └── proximity-redis/
                        └── route.ts # Coordinates matchmaking pings
```

---

### 8. Best Practices

*   **Acquire Locks**: Use Redis locks (`SET key value NX PX`) when matching drivers to riders to prevent double assignments.
*   **Limit Search Candidates**: Cap the list of candidates returned by `GEOSEARCH` to a small number (e.g. `LIMIT 10`) before querying routing matrices to optimize query performance.

---

### 9. Common Mistakes

1.  **Omitting busy state checks**: Assigning order allocations without verifying the driver's current availability status.
2.  **Using direct distance calculations**: Matching drivers based on direct distance lines instead of street routing distance. A driver who is physically close might be separated by a river, resulting in a long travel ETA. Always use routing distance for final matches.

---

### 10. Performance Tips

*   **Pipelining**: Batch driver availability checks in Redis using pipelines to minimize network roundtrips.

---

### 11. Interview Questions

1.  **How do you prevent race conditions when matching multiple riders to nearby drivers concurrently?**
    *   *Answer*: We use Redis transaction locks. When a driver candidate is selected, we perform an atomic write using `SET driver:101:status busy NX EX 30`. The `NX` option ensures the write only succeeds if the key does not already exist, preventing other riders from booking the same driver.
2.  **Why do we filter candidates by direct distance before calculating street routing ETAs?**
    *   *Answer*: Calculating street routing ETAs using travel matrices requires significant CPU. Direct distance checks using Redis `GEOSEARCH` are fast but ignore road layouts. Using `GEOSEARCH` first filters out drivers who are too far, leaving a small number of candidates to evaluate for street travel times.

---

### 12. Principal Engineer Notes

At global ride-hailing scales (like **Uber Dispatch**), matchmaking uses hexagonal indices (H3).
Drivers and riders are partitioned into H3 hexagon index grids. The matching service only checks drivers who are in the rider's H3 grid cell or adjacent cells, minimizing the number of database queries.

---

### 13. Homework

1.  **Concurrency Testing**: Draw a sequence diagram mapping two riders attempting to book the same driver concurrently.
2.  **OTA queries**: Write a SQL query that retrieves all unassigned drivers inside a target zone.

---

### 14. Mini Project

Build a Node script that simulates riders requesting rides, checks driver availability, locks matched drivers in Redis, and handles order cancellations.
