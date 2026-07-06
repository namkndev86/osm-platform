# ADR-0011: Redis Caching & Vector Tile CDN Rules

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To transition our GIS platform to production-grade readiness, we must handle high-throughput and minimize request latencies under load. We need:
1.  **Caching Strategy**: Cache highly repetitive spatial queries (like routing distance matrices and search queries) to reduce CPU and DB load.
2.  **CDN Caching Rules**: Deliver vector tiles to millions of concurrent map viewers without overwhelming the Rust-based Martin tile server.
3.  **Offline Support**: Serve map backgrounds in disconnected regions (offline sites, intranet setups) with minimal server overhead.

---

## 2. Options Considered

### Option A: Direct DB Querying only
*   **Summary**: Rely on GIN indexes and OSRM speed to answer all requests directly.
*   **Cons**: Monolithic bottlenecks. Under heavy vehicle fleet loads (e.g., millions of API hits/min), PostGIS and OSRM C++ processes will exhaust CPU threads, increasing response latency.

### Option B: Local File Caching
*   **Summary**: Cache routes and geocodes to the local server disk.
*   **Pros**: Simple structure.
*   **Cons**: Slow I/O and does not scale across multiple API load-balanced servers.

### Option C: Redis + CDN Edge Caching + PMTiles offline package (Selected)
*   **Summary**: Append a Redis service for dynamic query caching, Cloudflare/Nginx rules for vector tiles, and PMTiles for offline rendering.
*   **Pros**:
    *   **Sub-millisecond API responses**: Redis serves cached JSON payloads directly in RAM, reducing route query times from 50ms to <1ms.
    *   **Edge scale capability**: CDN caches vector tile protobuf responses (`.mvt`), shielding Martin from redundant queries.
    *   **Serverless offline map hosting**: PMTiles bundles all regional tiles into a single file readable via HTTP range headers, removing active DB dependencies.
*   **Cons**: Adds a Redis cluster runtime dependency.

---

## 3. Decision

We chose **Option C**. It covers all production facets: caching dynamic routes/searches in Redis, caching vector tiles at edge CDNs, and supporting offline deployment via PMTiles.

---

## 4. Production Request Flow

```
                      Client Map Viewer Query
                                 |
             /-------------------+-------------------\
            /                                         \
    Vector Tile Request                       Dynamic Route / Search
           |                                           |
           v                                           v
     [Edge CDN / Proxy]                         [API Gateway]
     * Cache-Control Year                       * Check Redis Cache
     * Gzip / Brotli Comp                              |
           |                                    /------+------\
    (Miss) | (Hit)                             /               \
           |   |                        (Hit) /         (Miss) \
           v   v                             v                  v
     [Martin Tile Server]               [Return RAM]    [PostGIS / OSRM Backend]
           |                                            * Write back to Redis
           v                                            * Return JSON payload
      [PostGIS DB]
```

---

## 5. Security & Verification Impact

*   **Security**: Redis binds to localhost within Docker, isolated from external public networks.
*   **Verification**: We verify the Redis container boots on port `6379`, and check Next.js builds successfully.
