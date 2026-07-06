# ADR-0004: PostGIS Schema and Indexing Strategy

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

We need to persist spatial entities (like POIs, vehicle locations, and geofences) in PostgreSQL. We must make architectural choices regarding:
1.  **Coordinate Reference System (SRID)**: Which coordinate system to enforce.
2.  **Spatial Type (Geometry vs. Geography)**: How to represent coordinates physically.
3.  **Spatial Indexing**: How to index columns to scale nearby search queries to thousands of concurrent users.

---

## 2. Options Considered

### Option A: Store raw Coordinates as float8 (latitude, longitude) columns
*   **Summary**: Use standard `double precision` columns for `lat` and `lng`, and query using the mathematical Haversine formula written in raw SQL or code.
*   **Pros**: No database extensions required; runs on standard PostgreSQL.
*   **Cons**: Lacks indexing for complex shapes (polygons, lines). Haversine calculations must scan the entire table ($O(N)$ complexity) since standard B-Tree indexes cannot index two-dimensional space.

### Option B: Use PostGIS `Geography` columns
*   **Summary**: Use `geography(Point, 4326)` and `geography(Polygon, 4326)`.
*   **Pros**: Calculations (distances, areas) are computed natively in meters on the WGS-84 ellipsoid, preventing scale distortions.
*   **Cons**:
    *   Significantly higher CPU overhead due to complex ellipsoidal calculations (spherical/ellipsoidal trigonometry).
    *   Fewer available PostGIS functions (many advanced geometry operations do not support the geography type).

### Option C: Use PostGIS `Geometry` columns with SRID 4326 (Selected)
*   **Summary**: Use `geometry(Point, 4326)` and `geometry(Polygon, 4326)`. Store as planar coordinates, and cast to `geography` on-demand for metric calculations.
*   **Pros**:
    *   Full support for all PostGIS functions (buffers, intersections, polygon clipping).
    *   Planar calculations are extremely fast.
    *   GiST indexes are highly mature and optimized.
*   **Cons**: Planar distance calculations are returned in degrees (which are distorted).
    *   *Mitigation*: Use `ST_Distance(geom1::geography, geom2::geography)` or `ST_DWithin(geom1, geom2, distance_in_meters, use_spheroid=true)` which automatically handles geodesic calculations in meters.

---

## 3. Decision

We chose **Option C (Geometry type with SRID 4326)**. It provides the best compromise of speed, function coverage, and index performance, while permitting precise ellipsoidal calculations by casting to `geography` during execution.

Implementation Parameters:
1.  Enforce **SRID 4326** for all spatial columns.
2.  Add **GiST (Generalized Search Tree)** indexes on all geometry fields.
3.  Structure proximity queries to use `ST_DWithin` with metric inputs.

---

## 4. Schema Indexing Parameters

To ensure high-throughput nearby search:
*   We use GiST indexing.
*   For read-heavy tables (like static POIs or store locators), we configure the index with `fillfactor = 90` to pack index pages tightly, reducing disk I/O during range queries.
*   We write spatial queries to use the bounding box operator `&&` implicitly (which is called automatically inside index-compatible functions like `ST_Contains` or `ST_DWithin`) to filter out 99% of candidates before running expensive exact vertex checks.

---

## 5. Security & Verification Impact

*   **Security**: Ensure database connections are securely managed via environment variables. Restrict geometry uploads to valid coordinate ranges to prevent malicious overflow values.
*   **Verification**: The integration test suite will launch a local PostGIS container, execute the schema, and verify index usage using PostgreSQL's `EXPLAIN` query diagnostics.
