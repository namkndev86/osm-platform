# ADR-0015: Geohash Indexing & Density Grid Aggregation

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

For Spatial Analytics, Smart Cities, and Logistics dashboards, displaying raw points becomes illegible when datasets scale to millions of markers (thematic marker cluttering). We must group coordinates into regular grid partitions to visualize hotspots. We need to decide:
1.  **Grid Index Model**: The cell geometry index (e.g. Hexagonal H3, Square Geohashes, or Rectangular Grid).
2.  **Aggregation Solver**: The pipeline to execute spatial groupings and compile grid boundaries.
3.  **Visualization Method**: The map styling format to express density count values (e.g., Choropleth maps, Heatmaps, or Extruded 3D pillars).

---

## 2. Options Considered

### Option A: Uber H3 Hexagonal Grid (WebAssembly Client)
*   **Summary**: Fetch all POI points, load `@uber/h3` JS libraries, group points into hexagons in the browser main thread, and compile GeoJSON coordinates.
*   **Cons**: Browser main thread bottlenecks when resolving over 50,000 coordinates, causing frame lags.

### Option B: PostGIS native ST_GeoHash Aggregation + WebGL step color ramp (Selected)
*   **Summary**: Compute spatial groups directly inside PostGIS using native functions: `ST_GeoHash` to group coordinates and `ST_GeomFromGeoHash` to construct cell boundaries. Expose a GeoJSON grid endpoint and style fill colors in MapLibre using data-driven style expressions.
*   **Pros**:
    *   **Sub-millisecond DB Aggregation**: Groups, counts, and boundary polygon compilations execute completely in compiled database C++ layers, returning lightweight GeoJSON grids to the browser.
    *   **No client-side load**: The client browser simply renders ready-made polygon cells, maintaining 60 FPS transitions.
    *   **Zero external dependencies**: Relies entirely on built-in PostGIS functions, keeping our docker/monorepo stacks lean.
*   **Cons**: Geohash grid boundaries are rectangular, which introduces minor diagonal length distortions at extreme latitudes compared to hexagonal partitions.

---

## 3. Decision

We chose **Option B**. It leverages native PostGIS geohashing and WebGL choropleth paint styles to deliver high-concurrency density grid rendering.

---

## 4. Geohash Precision Grid Offsets

| Precision Level | Character Length | Cell Width (Equator) | Cell Height (Equator) |
| :--- | :--- | :--- | :--- |
| **5** | 5 | $\approx 4.9$ km | $\approx 4.9$ km |
| **6** | 6 | $\approx 1.2$ km | $\approx 0.6$ km |
| **7** | 7 | $\approx 150.0$ m | $\approx 150.0$ m |

---

## 5. Security & Verification Impact

*   **Security**: Inputs (`precision`) are parsed and validated to fall within range `5-8` before formatting database queries.
*   **Verification**: We verify that toggling "Density Grid" draws grid boxes with color gradients matching regional POI densities.
