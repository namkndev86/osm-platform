# Phase 15: High-Throughput Telemetry with Redis Geo
## Lesson 15.1: Redis Geospatial Indexes & Commands

---

### 1. Concept

**Redis Geospatial Indexing** provides in-memory spatial storage and query commands optimized for low-latency operations. Instead of storing complex geometries, Redis represents point coordinates internally as 52-bit geohash integers mapped within a standard **Sorted Set (ZSET)**. This enables sub-millisecond proximity queries at massive concurrency scales.

---

### 2. Architecture

The following diagram maps how coordinates are converted to Geohash integers and stored in Redis Sorted Sets:

```
    [Coordinate input]  =====>  [52-bit Geohash encoding]  =====>  [Redis Sorted Set (ZSET)]
    lon: 9.52, lat: 47.16         e.g., 34810294729103              Score: 34810294729103
                                                                    Member: "truck_01"
```

---

### 3. Real World Example

In a **Ride-Hailing Driver Locator** (like Uber or Lyft):
*   A user opens the app, and the map needs to show the 5 closest drivers within a 1-kilometer radius.
*   **Without Redis**: The app queries PostGIS on every map load, running a spatial join that locks the database as concurrent users scale.
*   **With Redis**: Drivers stream coordinates to Redis using `GEOADD`. The app queries closest drivers using `GEOSEARCH` in RAM, resolving search results in under 1 millisecond.

---

### 4. Why It Exists

*   **Sub-millisecond latency**: telematics streams require processing thousands of coordinate updates per second. Relational databases face bottlenecks due to disk writes and transactions. Redis resolves operations in RAM.
*   **Sorted Set Efficiency**: By encoding coordinates as geohash numbers and storing them as ZSET scores, Redis reduces proximity searches to simple index range lookups, bypassing geometry engine overhead.

---

### 5. How It Works

#### 1. GEOADD
`GEOADD key longitude latitude member`
*   Encodes the longitude/latitude coordinates into a 52-bit Geohash integer.
*   Adds the integer value to a Sorted Set (`ZSET`) under the specified key, using the geohash score as the sorting value.

#### 2. GEOSEARCH (Replaces GEORADIUS in modern Redis)
`GEOSEARCH key FROMLONLAT longitude latitude BYRADIUS radius m WITHDIST`
*   Calculates the geohash range corresponding to the search radius.
*   Performs a score range scan on the Sorted Set to locate candidate members.
*   Calculates the geodesic distance between candidate coordinate points in memory, returning matching records.

---

### 6. Code Example

Our Redis telemetry endpoint is implemented inside [`route.ts`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/app/api/telemetry/proximity-redis/route.ts).

Here is the TypeScript implementation of Redis geospatial command operations:

```typescript
import { createClient } from 'redis';

async function queryRedisGeospatial() {
  const client = createClient();
  await client.connect();

  // 1. Update vehicle position in Redis (GEOADD)
  await client.geoAdd('vehicles:locations', {
    longitude: 9.5218,
    latitude: 47.1612,
    member: 'vehicle_101'
  });

  // 2. Search for nearby vehicles within 500 meters (GEOSEARCH)
  const nearby = await client.geoSearch(
    'vehicles:locations',
    { longitude: 9.5210, latitude: 47.1600 },
    { radius: 500, unit: 'm' },
    ['WITHDIST', 'WITHCOORD']
  );

  console.log('Nearby vehicles in memory:', nearby);
  await client.disconnect();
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
                        └── route.ts # Executes GEOADD and GEOSEARCH commands
```

---

### 8. Best Practices

*   **Memory Overhead**: Sorted Sets consume RAM. Clean up old coordinates using TTL expiration pipelines (e.g. deleting inactive vehicle keys) to keep memory usage balanced.
*   **Use Pipelining**: When updating multiple vehicle coordinates, use Redis pipelining (`client.multi()`) to batch commands, minimizing network roundtrips.

---

### 9. Common Mistakes

1.  **Mismatching coordinate order**: Passing parameters as `latitude, longitude` instead of `longitude, latitude`. Redis expects longitude first.
2.  **Using GEORADIUS in new deployments**: Running the deprecated `GEORADIUS` command instead of `GEOSEARCH`. Use `GEOSEARCH` in new code as it is faster and supports multiple search shape inputs (boxes, circles).

---

### 10. Performance Tips

*   **Key Partitioning**: Instead of storing all vehicles globally in a single `vehicles:locations` key, partition keys by city/region (e.g. `vehicles:locations:london`, `vehicles:locations:paris`) to keep sets smaller and speed up scans.

---

### 11. Interview Questions

1.  **How does Redis store geospatial coordinates internally?**
    *   *Answer*: Redis converts coordinates into a 52-bit Geohash integer. It stores this integer as the score inside a Sorted Set (ZSET), mapping the member name to this score. Proximity searches are executed by translating the search radius into geohash ranges and performing range scans on the ZSET scores.
2.  **What is the benefit of GEOSEARCH over traditional database spatial joins?**
    *   *Answer*: `GEOSEARCH` executes entirely in-memory, bypassing disk write overhead and table locking constraints. Range lookups on ZSET geohash scores run in $O(\log(N) + M)$ complexity (where $N$ is total members and $M$ is matching results), resolving queries in microseconds.

---

### 12. Principal Engineer Notes

At global fleet scale (like **Lyft matchmaking**), Redis geospatial coordinates are updated using TTL keys.
Vehicle positions are stored with a 10-second expiration. If a driver drops connection, their location key automatically expires, ensuring matchmaking searches only evaluate active drivers.

---

### 13. Homework

1.  **Memory Calculation**: Estimate the RAM required to store 100,000 active vehicle coordinates in Redis.
2.  **Command Translation**: Write out the redis-cli command syntax to locate all members within a 2-kilometer bounding box.

---

### 14. Mini Project

Build a Node script that seeds 500 POIs into Redis, queries coordinates, and benchmarks the execution time of 10,000 search iterations.
