# Phase 10: System Optimization & Caching
## Lesson 10.2: Vector Tile CDN Caching & Compression

---

### 1. Concept

Map tiles represent the highest network payload demand of any web map application. A single vector tile layer at high zoom levels contains thousands of geometries represented as Map Vector Tile (`.mvt`) binary protobuf payloads. Because base map data (streets, buildings, water features) is static between OSM version imports, we must enforce aggressive **CDN (Content Delivery Network)** caching and binary compression rules to shield our Martin tile server from processing load.

---

### 2. Architecture

The following diagram maps the cache validation layers of map tile delivery:

```
                            Vector Tile Query
                         (GET /pois/14/8640/5780.mvt)
                                     |
                                     v
                          [CDN Edge / Cloudflare]
                          * Check MVT cache key
                          /                      \
                  (Hit)  /                        \  (Miss)
                        v                          v
                Return ProtoBytes           [Nginx Reverse Proxy]
                  Directly to Client        * Apply Brotli / Gzip compression
                                            * Check Cache-Control headers
                                                   |
                                                   v
                                          [Martin Tile Server]
                                          * Query PostGIS geometry
                                          * Compile binary protobuf bytes
```

---

### 3. Real World Example

In a **Public City Smart Map Portal**:
*   A major event triggers a traffic peak. 100,000 citizens open the map page simultaneously.
*   **Without CDN Caching**: The client browsers send 100,000 HTTP requests directly to the server. Martin tries to generate 100,000 `.mvt` binary packets, running SQL queries in PostGIS. The database database memory buffers overload, crashing the map server.
*   **With CDN Caching**: The first user generates the tiles. The CDN caches them at the edge. The subsequent 99,999 users pull tiles from edge nodes in milliseconds, with zero load reaching the backend map server.

---

### 4. Why It Exists

*   **Database Shielding**: Compiling MVT buffers using SQL `ST_AsMVT` uses significant database CPU and RAM. Caching tiles at the proxy layer reduces database queries by over 98%.
*   **Latency Optimization**: MVTs must reach client browsers within 30-50 milliseconds to preserve smooth rendering transitions. CDNs serve tiles from nodes located geographically close to the user, bypassing network latency.

---

### 5. How It Works

#### HTTP Cache Headers
We use the `Cache-Control` header to control browser and proxy behavior:
*   `Cache-Control: public, max-age=31536000, immutable`
    *   `public`: Allows both browser and edge proxies to cache the payload.
    *   `max-age=31536000` (1 year): Tells the browser to reuse the tile without validating.
    *   `immutable`: Tells the browser that the resource will never change.

#### Tile Compression
Binary protobuf MVTs are highly compressible:
*   **Gzip**: Standard compression supported by all web servers and browsers. Reduces MVT sizes by $\approx 60\%$.
*   **Brotli**: Modern compression algorithm yielding up to 20% better compression ratios than Gzip, reducing MVT sizes further.

---

### 6. Code Example

Here is a standard Nginx reverse proxy configuration block for caching and compressing vector tiles served by our Martin server:

```nginx
# Nginx Cache Zone configuration
proxy_cache_path /var/cache/nginx/tiles levels=1:2 keys_zone=tile_cache:10m max_size=5g inactive=7d use_temp_path=off;

server {
    listen 80;
    server_name maps.osm-platform.local;

    # Enable Brotli / Gzip compression on Vector Tiles
    gzip on;
    gzip_types application/vnd.mapbox-vector-tile application/x-protobuf;
    gzip_min_length 1000;

    location / {
        proxy_pass http://localhost:3000; # Proxy requests to Martin
        
        # Enable Caching
        proxy_cache tile_cache;
        proxy_cache_key "$request_uri";
        proxy_cache_valid 200 302 7d; # Cache successful tiles for 7 days
        proxy_cache_use_stale error timeout updating http_500 http_502;
        
        # Override headers from Martin
        proxy_hide_header Cache-Control;
        add_header Cache-Control "public, max-age=604800, immutable";
        
        # Add Cache Status header for debugging
        add_header X-Cache-Status $upstream_cache_status;
    }
}
```

---

### 7. Folder Structure

```
packages/
└── database/
    └── docker-compose.yml # martin container configuration
```

---

### 8. Best Practices

*   **Zoom-Specific Caching**:
    *   **Z0-Z10 (Global/Macro View)**: Hardcode these static tiles to never expire (`max-age=31536000`) because macro street networks rarely shift.
    *   **Z14-Z18 (Micro Street View)**: Set shorter TTLs (e.g. 7 days) to capture local OSM building additions.
*   **Enable Stale-While-Revalidate**: Allow CDNs to serve stale tiles to clients while refreshing the cache in the background.

---

### 9. Common Mistakes

1.  **Omitting content-type mapping**: Not registering `application/vnd.mapbox-vector-tile` or `application/x-protobuf` in your compression type lists. Nginx will default to serving vector tiles uncompressed, increasing bandwidth costs.
2.  **Omitting CORS headers**: Failing to configure CORS headers (`Access-Control-Allow-Origin: *`) on your CDN cache rules, causing client mapping canvases to block tile downloads due to cross-origin policies.

---

### 10. Performance Tips

*   **GeoJSON Simplification**: Prior to compiling MVTs in PostGIS, run `ST_SimplifyPreserveTopology(geom, tolerance)` to prune redundant geometry vertices at lower zoom levels, reducing MVT file sizes.

---

### 11. Interview Questions

1.  **Why do we apply Brotli/Gzip compression to Mapbox Vector Tiles (.mvt)?**
    *   *Answer*: Vector tiles are binary protobuf files that contain coordinates, metadata tags, and strings. Because these coordinates represent relative integers and share repetitive keys (e.g., repeating tag names like "highway"), they contain highly redundant patterns. Text compression algorithms like Brotli or Gzip compress these files by up to 70%, reducing network load.
2.  **Explain the impact of the 'immutable' directive in Cache-Control headers.**
    *   *Answer*: The `immutable` directive tells the browser that the vector tile payload will never change. When the user reloads the map page, the browser does not send a conditional `If-None-Match` or `If-Modified-Since` request to validate the tile with the server, loading it directly from the local disk cache and eliminating network round-trips.

---

### 12. Principal Engineer Notes

At global enterprise scale (like **Mapbox** or **Google Maps**), CDN cache hit ratios are monitored closely.
Principal Engineers configure CDN cache keys to incorporate the OSM database build version index (e.g., `/tile/v14.3.0/{z}/{x}/{y}.mvt`). When the OSM database is updated, the version index is incremented, purging the entire cached catalog globally without manual cache flushes.

---

### 13. Homework

1.  **Compression analysis**: Measure the file size of a vector tile containing buildings before and after running Gzip compression.
2.  **Configuration**: Write a Cloudflare Page Rule configuration that caches all `.mvt` requests with a Cache Level of "Cache Everything" and an Edge Cache TTL of 1 month.

---

### 14. Mini Project

Write an Nginx configuration file that runs locally in Docker, caching tile queries from your Martin instance and appending `X-Cache-Status` headers.
