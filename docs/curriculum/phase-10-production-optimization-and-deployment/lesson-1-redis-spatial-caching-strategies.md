# Phase 10: System Optimization & Caching
## Lesson 10.1: Redis Spatial Caching Strategies

---

### 1. Concept

**Redis** is an in-memory key-value database optimized for sub-millisecond lookups. In a GIS platform, dynamic routing calculations (OSRM matrix solvers) and full-text geocoding search queries consume significant CPU and database threads. Caching these response payloads in Redis prevents redundant computations, reducing API query latencies to less than 1 millisecond.

---

### 2. Architecture

The following diagram maps the caching lookup lifecycle of dynamic GIS queries:

```
                            Client API Request
                         (e.g., GET /api/geocode?q=cafe)
                                     |
                                     v
                           [Check Cache in Redis]
                          /                      \
                  (Hit)  /                        \  (Miss)
                        v                          v
                Return Cached JSON             Query Database
                   From Memory                  (PostGIS / OSRM)
                                                       |
                                                       v
                                               Write JSON to Redis
                                                 (Set Cache TTL)
```

---

### 3. Real World Example

In a **Last-Mile Delivery Dispatch Dashboard**:
*   Dispatchers frequently click the same pickup and delivery coordinates to estimate travel times.
*   **Without Cache**: OSRM traverses the graph cells on every click, consuming CPU cores.
*   **With Cache**: The route JSON is saved in Redis using a coordinate hash key (e.g. `route:lat1,lon1:lat2,lon2`). The next dispatcher requesting the same path gets the route instantly from RAM, saving OSRM computation power.

---

### 4. Why It Exists

*   **Concurrency limits**: Single PostGIS instances can quickly bottleneck under concurrent spatial join loops. Redis handles over 100,000 read requests per second on a single thread.
*   **Data Stabilities**: Spatial base maps (OSM POIs and street graphs) do not change frequently. Caching static geocoding queries for 24 hours preserves database resources.

---

### 5. How It Works

#### Hash Keys for Spatial Coordinates
Because coordinates contain floating-point variations, caching queries requires rounding them to a set grid size to catch close inputs.
*   *Key Normalization*: Round longitude and latitude values to 5 decimal places ($\approx 1.1$ meters accuracy) to capture clicks at the same location.
*   *Cache Key Structure*: `geo:geocode:${hash_query}` or `geo:route:${start_lat},${start_lon}:${end_lat},${end_lon}`.

#### Cache Expiration (TTL)
*   **Geocoding Queries**: 24-hour TTL (`86400` seconds). Address listings rarely update within a single day.
*   **Dynamic Routes**: 1-hour TTL (`3600` seconds). Traffic speeds and construction blocks can modify routing recommendations throughout the day.

---

### 6. Code Example

Here is a TypeScript implementation of a Redis caching wrapper inside a Next.js Serverless API route:

```typescript
import { createClient } from 'redis';

// Initialize Redis Client
const redisClient = createClient({ url: 'redis://localhost:6379' });
redisClient.on('error', (err) => console.error('Redis Client Error', err));

export async function fetchWithCache(
  cacheKey: string,
  ttlSeconds: number,
  dbFallback: () => Promise<any>
): Promise<any> {
  // Connect to Redis if not already connected
  if (!redisClient.isOpen) {
    await redisClient.connect().catch(() => null); // Fallback gracefully if Redis is down
  }

  if (redisClient.isOpen) {
    try {
      const cachedData = await redisClient.get(cacheKey);
      if (cachedData) {
        return JSON.parse(cachedData); // Return cache hit
      }
    } catch (err) {
      console.error('Redis fetch error:', err);
    }
  }

  // Cache miss: Execute database/OSRM query fallback
  const freshData = await dbFallback();

  if (redisClient.isOpen && freshData) {
    try {
      // Save query response to Redis with TTL
      await redisClient.setEx(cacheKey, ttlSeconds, JSON.stringify(freshData));
    } catch (err) {
      console.error('Redis write error:', err);
    }
  }

  return freshData;
}
```

---

### 7. Folder Structure

```
packages/
└── database/
    └── docker-compose.yml # Orchestrates local Redis service instances
```

---

### 8. Best Practices

*   **Failsafe Decoupling**: Always wrap Redis commands in `try/catch` blocks. If the Redis container crashes or runs out of memory, the API must log the error and fall back to querying the database directly, preserving system uptime.
*   **Key Namespaces**: Organize cache entries using clean colon namespaces (e.g. `gis:routing:v1:car:coords`). This allows developers to flush specific sets of keys using wildcard patterns during database updates.

---

### 9. Common Mistakes

1.  **Caching Unbounded Coordinates**: Creating cache keys using raw GPS coordinates containing 10 decimal places. GPS jitter ensures that subsequent clicks on the same location contain minor variations, bypassing the cache and filling Redis memory with redundant entries. Round coordinates before hashing.
2.  **Omitting TTL**: Caching route distance matrices with infinite expiration times, resulting in delivery fleets routing vehicles down streets closed for repairs.

---

### 10. Performance Tips

*   **Eviction Policies**: Configure your Redis instance with the **`allkeys-lru`** (Least Recently Used) eviction policy. When Redis memory fills up, it will automatically evict the least popular cached coordinates first.

---

### 11. Interview Questions

1.  **Why do we round coordinates to 5 decimal places before constructing Redis cache keys?**
    *   *Answer*: Raw coordinates contain high-precision decimal offsets. Due to user hand jitter when clicking maps or GPS device signal fluctuations, a vehicle stopping at the same building will report slightly different coordinates (e.g. `9.521845` vs `9.521847`). Rounding to 5 decimal places groups coordinates within $\approx 1.1$ meters, aligning queries to the same location block and raising cache hits.
2.  **How do you handle a Redis cache connection failure in production?**
    *   *Answer*: The caching layer must implement a failsafe fallback mechanism. All Redis client connections and query execution commands are wrapped in try-catch statements. If the Redis service is unreachable, the system registers the exception, bypasses the cache, and forwards the query to PostGIS or OSRM, serving the request without interruption.

---

### 12. Principal Engineer Notes

At global enterprise scale (like **Lyft** or **Grab**), Redis caches are clustered.
Because vehicle routes are requested continuously, distance matrices are cached using localized geohash partitions (e.g., caching all routes inside a region to specific Redis nodes), keeping lookup latencies low.

---

### 13. Homework

1.  **Coordinate Precision**: Calculate the physical distance range represented by rounding coordinates to 4 decimal places versus 6 decimal places at the Equator.
2.  **Key Evictions**: Analyze the difference in behavior between Redis' `allkeys-lru` and `volatile-lru` eviction configurations.

---

### 14. Mini Project

Build a Node.js script that connects to a local Redis container, runs a loop simulating 10,000 geocoding query cache hits, and outputs the lookup time histogram.
