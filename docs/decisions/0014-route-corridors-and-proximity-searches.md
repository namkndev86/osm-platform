# ADR-0014: Route Corridors & Proximity Searches

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

For Fleet Logistics, Transport Management Systems (TMS), and Delivery platforms, dispatchers must identify POIs (such as gas stations, EV charging ports, or rest stops) located within a specific proximity (e.g. 200 meters) along calculated driving route segments. We must decide:
1.  **Metric Buffering**: How to calculate physical metric buffer boundaries (in meters) over geographic geometries (degree coordinates).
2.  **Along-Route Query Matching**: The most optimal PostGIS query pattern to find POIs flanking a route path.
3.  **Visualization Overlay**: How to display search corridors dynamically on WebGL mapping canvases.

---

## 2. Options Considered

### Option A: ST_Buffer + ST_Intersects (Geometry Joins)
*   **Summary**: Compute the buffer polygon in Node or PostGIS using `ST_Buffer(route_line, buffer_distance)`, and then query POIs using `ST_Intersects(poi_geom, buffer_polygon)`.
*   **Cons**: Compiling high-vertex buffer polygons along route lines with hundreds of points consumes significant CPU. Running intersections on complex polygons degrades query performance under load.

### Option B: ST_DWithin (Geography Index Joins) (Selected)
*   **Summary**: Query PostGIS directly using the `ST_DWithin` operator comparing the route LineString geometry and target POIs using geography casts: `ST_DWithin(poi_geom::geography, route_geom::geography, distance_meters)`. Generate the visual corridor polygon separately using `ST_Buffer` for rendering.
*   **Pros**:
    *   **GiST Index Acceleration**: `ST_DWithin` leverages spatial GiST indexes efficiently by executing index distance lookups.
    *   **No geometry generation overhead**: Evaluates proximity directly without generating intermediate buffer polygon vertices for search matching.
    *   **Metric Precision**: Using `geography` type guarantees distance comparisons are executed in metric space (meters) rather than degree conversions.
*   **Cons**: Requires double geography casting, which adds minor conversion overhead.

---

## 3. Decision

We chose **Option B**. It provides the highest search performance by avoiding complex buffer polygon queries while retaining exact metric precision.

---

## 4. Corridor Buffering Query Flow

```
                      Client Route Calculations
                                 |
                                 v
                     [PostGIS Geography Query]
            /--------------------+--------------------\
           /                                           \
    [Generate Visual Buffer]                    [Query Matching POIs]
    * ST_Buffer(route, distance)                * ST_DWithin(poi, route, distance)
    * Returns Corridor Polygon                  * Returns POI coordinates list
           \                                           /
            \--------------------+--------------------/
                                 |
                                 v
                   Map Canvas Rendering Overlay
```

---

## 5. Security & Verification Impact

*   **Security**: Coordinate inputs are parsed and validated prior to SQL query formatting.
*   **Verification**: We verify that drawing routes on the map dynamically draws a shaded corridor and highlights nearby POIs.
