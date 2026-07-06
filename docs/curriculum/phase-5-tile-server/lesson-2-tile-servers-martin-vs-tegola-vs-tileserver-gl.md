# Phase 5: Tile Server
## Lesson 5.2: Tile Servers & The Rendering Pipeline

---

### 1. Concept

A **Vector Tile Server** acts as the middleware between a spatial database (PostGIS) and a client rendering canvas (MapLibre GL JS). Its primary role is to intercept tile requests (formatted as `/layer/z/x/y.mvt`), execute database queries to retrieve geometries intersecting the tile bounds, compress the resulting vector geometries into Mapbox Vector Tiles (MVT) protobuf buffers, and stream them over HTTP.

This lesson compares tile servers (**Martin**, **Tegola**, and **TileServer GL**) and explains the step-by-step SQL mechanics of the **dynamic MVT rendering pipeline**.

---

### 2. Architecture

The following diagram maps the data transformation lifecycle from the raw SQL table to the client screen:

```
[1. Client Request]   --> Get Tile: /osm_roads/14/8625/5753.mvt
                               |
                               v
[2. Martin Middleware]--> Converts Z/X/Y index to a bounding envelope (BBOX)
                               |
                               v
[3. PostGIS Database] --> Run Query:
                          1. Find geometries intersecting BBOX (&& operator)
                          2. Simplify and scale to tile coords: ST_AsMVTGeom()
                          3. Encode table rows into Protobuf block: ST_AsMVT()
                               |
                               v
[4. HTTP Stream]      --> Stream gzip binary protobuf (application/x-protobuf)
                               |
                               v
[5. MapLibre Client]  --> Parses protobuf in Web Worker, renders vectors via WebGL
```

---

### 3. Real World Example

Consider **Fleet Tracking** (like Uber or delivery fleets):
1.  Vehicle locations are updating every 5 seconds in PostGIS.
2.  The dispatcher's dashboard map requests the dynamic vehicle layer: `/vehicles/{z}/{x}/{y}.mvt`.
3.  The tile server runs a query against PostGIS, packing the latest coordinates into MVTs in real-time.
4.  The browser receives the binary MVT stream and draws moving car icons on the screen using WebGL canvas, bypassing static caching delays.

---

### 4. Why It Exists

To query and package vector tiles dynamically, the database must perform coordinate transformations:
*   Standard coordinates are stored in geographic degrees (WGS84, SRID 4326).
*   Vector tiles require coordinates in **local tile grid pixels** (ranging from $0$ to $4095$ relative to the tile's top-left corner).
*   PostGIS introduces the native C functions **`ST_AsMVTGeom`** and **`ST_AsMVT`** to perform this coordinate translation and protobuf packaging directly inside the database, avoiding high serialization latencies in middleware.

---

### 5. How It Works

#### Ingestion Tooling Comparison

1.  **Martin (Rust)**:
    *   *Features*: Written in Rust. Zero-config table auto-discovery. Natively handles composite layers and custom query functions.
    *   *Speed*: Fast, low RAM footprint.
2.  **Tegola (Go)**:
    *   *Features*: Written in Go. Requires writing a YAML configuration file. Great for caching tiles to S3, but config-heavy.
3.  **TileServer GL (Node.js)**:
    *   *Features*: NodeJS wrappers around Mapbox GL Native. Used primarily to generate **raster tiles** from vector styles on the server (server-side rendering). Heavy memory consumption.

#### The SQL Pipeline

To generate a tile, the tile server translates the tile coordinates $Z, X, Y$ into a geographic bounding box envelope: `bbox_geom`.
It then executes the following SQL template:

```sql
WITH 
-- Step 1: Filter and transform geometries to tile coordinates
tile_geom AS (
    SELECT 
        id, 
        name,
        -- Converts 4326 geometry into tile grid coordinates (default extend: 4096)
        ST_AsMVTGeom(geom, ST_MakeEnvelope(-122.5, 37.7, -122.3, 37.85, 4326), 4096, 64, true) as geom
    FROM pois
    -- Fast spatial filter using the && bounding box index operator
    WHERE geom && ST_MakeEnvelope(-122.5, 37.7, -122.3, 37.85, 4326)
)
-- Step 2: Encode the result rows into the binary MVT protobuf format
SELECT ST_AsMVT(tile_geom, 'pois_layer') as mvt FROM tile_geom;
```

---

### 6. Code Example

See the production Docker Compose setup for our Martin configuration in [`docker-compose.yml`](file:///home/namnk/ws/github/osm-platform/packages/database/docker-compose.yml).

The automated verification of the tile server catalog and MVT delivery is implemented in [`verify-tiles.sh`](file:///home/namnk/ws/github/osm-platform/packages/database/verify-tiles.sh).

```bash
# Executing query checks against Martin Catalog API
curl -s http://localhost:3000/catalog

# Requesting a specific MVT protobuf tile
curl -i http://localhost:3000/osm_roads/14/8625/5753
```

---

### 7. Folder Structure

```
packages/
└── database/
    ├── docker-compose.yml    # Runs Postgres/PostGIS and Martin
    └── verify-tiles.sh       # Automation verification script
```

---

### 8. Best Practices

*   **BBOX Margins**: When calling `ST_AsMVTGeom(geom, bbox, extent, buffer_width, clip)`, set the buffer width to `64` or `128` units. This extends features slightly beyond the tile boundary, preventing street names or symbols from being clipped or cut in half at the tile border.
*   **Simplify Geometries**: Always use the clipping and simplification parameters inside `ST_AsMVTGeom` to reduce coordinate complexity for low zoom levels.
*   **Database Pools**: Dynamic MVT queries can saturate database connections. Set up a dedicated PostgreSQL connection pool for the tile server, isolated from transactional API pools.

---

### 9. Common Mistakes

1.  **Neglecting Index Filters**: Writing the `ST_AsMVTGeom` query without a `WHERE geom && BBOX` clause. This forces PostgreSQL to scan and transform every coordinate in the table before clipping, resulting in query timeouts.
2.  **Mismatched SRID**: Passing a geometry with SRID 4326 to `ST_AsMVTGeom` with a bounding box envelope defined in SRID 3857, which yields empty or corrupted tile coordinate offsets.

---

### 10. Performance Tips

*   **PostgreSQL Function Indexing**: If you write custom SQL queries inside Martin using function helpers, make sure to index the function results using functional GiST indexing.
*   **Gzip Compression**: Enable Gzip compression at the ingress proxy level (Nginx, Caddy) for content type `application/x-protobuf`. MVTs compress exceptionally well, cutting load times by up to 5x.

---

### 11. Interview Questions

1.  **How does ST_AsMVTGeom transform coordinates?**
    *   *Answer*: It clips geometries to the tile's bounding box and translates their coordinate values from geographic reference systems (like latitude/longitude degrees) into Cartesian integer values relative to the tile's grid extent (default is $4096 \times 4096$ units), setting $(0,0)$ at the top-left corner of the tile.
2.  **Why is Martin faster than Node.js based tile servers?**
    *   *Answer*: Martin is written in Rust, utilizing a multi-threaded, parallel async runtime. It compiles directly to native machine code without JavaScript interpreter overhead. It handles connection pools efficiently, has zero garbage-collection latency, and passes binary buffers directly to network sockets.

---

### 12. Principal Engineer Notes

At enterprise scale (like **Grab** or **Uber** displaying active delivery networks), querying PostGIS dynamically on every viewport movement causes database performance degradation.
Principal GIS architects use a **Hybrid Caching Ingress**:
1.  Dynamic layers (like moving vehicle markers) are queried directly from memory caches (Redis/GeoJSON) using lightweight API WebSockets.
2.  Base vector tiles (roads, buildings, administrative boundaries) are pre-rendered and served as static PMTiles cached on edge CDNs.
3.  The client browser overlays the dynamic WebSocket layer on top of the static vector tiles layer in real-time.

---

### 13. Homework

1.  **SQL Challenge**: Write a custom SQL function in PostGIS that returns a dynamic vector tile containing only roads that have a speed limit greater than 50 km/h.
2.  **Tuning verification**: Monitor the memory consumption of the Martin docker container during a load test requesting 1,000 tiles per second.

---

### 14. Mini Project

Create a custom SQL migration script that wraps the `ST_AsMVT` query template inside a PostgreSQL store function, allowing you to fetch vector tiles using a simple RPC call.
