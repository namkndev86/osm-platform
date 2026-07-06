# ADR-0006: Vector Tile Server Selection & Architecture

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To display geographic data on a web map (buildings, roads, and POIs), we need to deliver map tiles to client browsers. We must select:
1.  **Tile Protocol**: Raster tiles (server-rendered image slices) versus Vector tiles (binary geometry data).
2.  **Static Distribution Format**: SQLite-based MBTiles versus cloud-optimized PMTiles.
3.  **Dynamic Tile Server Engine**: Evaluate Tegola, TileServer GL, and Martin for streaming real-time PostGIS data.

---

## 2. Options Considered

### Option A: Raster Tiles (PNG/JPG) served via TileServer GL
*   **Summary**: Server renders map images and caches them. The browser loads static images.
*   **Pros**: Highly compatible with legacy web browsers; low CPU requirements on the client.
*   **Cons**:
    *   **High Server Load**: Server-side CPU must render and paint every single pixel on-the-fly.
    *   **Massive Bandwidth**: Transmitting heavy image files consumes substantial network bandwidth.
    *   **Rigid Styling**: Map styles (colors, font sizes) are burned into the image. Changing style requires re-rendering/clearing the server cache.

### Option B: Vector Tiles (MVT) served via Tegola
*   **Summary**: Stream raw geometries in Mapbox Vector Tile format (compressed protocol buffers).
*   **Pros**: Preserves spatial resolution; client-side GPU (WebGL/MapLibre) handles styling, enabling smooth zooming, rotation, and dynamic theme swaps.
*   **Cons**: Tegola requires manual YAML configurations defining queries, layers, and zoom limits for every single database table, creating configuration churn.

### Option C: Vector Tiles (MVT) served via Martin (Selected)
*   **Summary**: Rust-based vector tile server featuring zero-configuration table discovery.
*   **Pros**:
    *   **High Performance**: Written in Rust, utilizing parallel execution pools and direct connection pipelines.
    *   **Auto-Discovery**: Martin scans PostGIS and automatically creates endpoints for all spatial tables (e.g. `osm_roads`, `osm_pois`) without manual YAML mapping files.
    *   **Native MVT Support**: Generates tile protocol buffers natively.
*   **Cons**: Dynamic generation from PostGIS requires indexing database connections.

---

## 3. Decision

We chose **Option C (Martin Vector Tile Server)**. Its Rust-backed execution speed and zero-configuration design make it the most maintainable and scalable tile engine for dynamic PostGIS spatial tables. 

For static base maps, we select **PMTiles** over MBTiles: PMTiles is cloud-native and operates using HTTP Range Requests, allowing us to host global base maps on object storage (MinIO/S3) without running any active tile server container.

---

## 4. Rendering Pipeline Architecture

```
PostGIS Spatial DB                 Martin Tile Server                 Client Browser (WebGL)
  [osm_roads Table]                  [Port 3000 API]                    [MapLibre GL JS Canvas]
         |                                  |                                       |
         |  (1) SQL Fetch                   |                                       |
         |---- ST_AsMVTGeom() --------------->                                      |
         |                                  |  (2) Compress Protobuf                |
         |                                  |---- application/x-protobuf ----------->
         |                                  |                                       |  (3) Paint roads on GPU
         |                                  |                                       |---- Style JSON evaluation
```

---

## 5. Security & Verification Impact

*   **Security**: Martin runs isolated in the database network. We bind its ports only to the API gateway layer or local network.
*   **Verification**: The integration test script `verify-tiles.sh` checks the `/catalog` JSON schema, and requests a binary Protobuf tile to verify successful database-to-protobuf generation.
