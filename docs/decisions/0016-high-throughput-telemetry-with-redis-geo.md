# ADR-0016: High-Throughput Telemetry with Redis Geo

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

In logistics fleet management and ride-hailing networks, coordinates are reported at high frequencies (e.g. every second per vehicle). Reading and writing these points directly to a relational database (PostGIS) to evaluate proximity alerts (such as finding nearby delivery drops or alerting drivers to hazards) creates severe CPU load and database locking. We need to decide:
1.  **Low-latency Caching Layer**: The database model for real-time spatial lookups.
2.  **Command Set**: The index operations used to represent coordinates and proximity thresholds.
3.  **Synchronization Pipeline**: How to load and sync POIs between PostGIS and the memory cache.

---

## 2. Options Considered

### Option A: PostGIS Temp Tables (SQL memory buffers)
*   **Summary**: Stream coordinates to a temporary unlogged table in PostGIS and run `ST_DWithin` checks.
*   **Cons**: Disk/WAL write operations still limit throughput to a few thousand pings per second.

### Option B: Redis Geospatial Index (Selected)
*   **Summary**: Store static POIs and dynamic vehicle locations in Redis geospatial keys using `GEOADD`. Proximity alerts are evaluated using `GEOSEARCH` in Redis RAM.
*   **Pros**:
    *   **Sub-millisecond latency**: Redis handles over 100,000 geospatial queries per second per core, resolving checks in RAM in microsecond timings.
    *   **Geohash Sorted Sets**: Redis stores coordinate pings internally as 52-bit Geohash integers within a Sorted Set (ZSET), enabling fast range queries without geometry compilation overhead.
    *   **In-Memory Seeding**: POIs are seeded from PostGIS to Redis on boot, using the relational database for source-of-truth storage while using Redis for fast indexing.
*   **Cons**: Memory consumption (RAM) scales with the number of POIs cached.

---

## 3. Decision

We chose **Option B**. It decouples transactional database operations from fast telemetry feeds, ensuring low latency and high scalability.

---

## 4. Telemetry Processing Topology

```
             [Moving Vehicle Telemetry ping]
                           |
                           v
              Next.js Telemetry Middleware
               /                       \
              / (Async Write Log)       \ (Real-Time Proximity Alert check)
             v                           v
     PostGIS Database            Redis Memory Cache
     * osm_telemetry logs        * GEOADD vehicle:location
                                 * GEOSEARCH pois:locations radius=500m
                                         |
                                         v
                            Sub-millisecond Alerts Output
```

---

## 5. Security & Verification Impact

*   **Security**: Redis connection endpoints are isolated within local docker container host networks.
*   **Verification**: We verify that telemetry coordinate updates trigger Redis proximity checks and return closest POIs in under 2 milliseconds.
