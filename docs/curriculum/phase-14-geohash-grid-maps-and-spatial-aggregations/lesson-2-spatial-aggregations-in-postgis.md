# Phase 14: Geohash Grid Maps & Spatial Aggregations
## Lesson 14.2: Spatial Aggregations in PostGIS

---

### 1. Concept

**Spatial Aggregations** group geographic features located within target spatial boundaries (e.g. grid cells, counties, or zoning polygons) to calculate aggregate metrics (such as counts, sums, or averages). Rather than running heavy spatial join intersections, PostGIS provides native geohash functions that allow grouping and boundary compilation to run entirely within the database in compiled C++ layers.

---

### 2. Architecture

The following diagram maps the database geohash grouping and boundary compilation pipeline:

```
                            osm_pois Coordinate Table
                                         |
                                         v
                            [Calculate ST_GeoHash]
                     * Convert points to string codes
                                         |
                                         v
                         [Group and Count by Geohash]
                     * Execute standard SQL GROUP BY
                                         |
                                         v
                       [Compile ST_GeomFromGeoHash]
                     * Rebuild boundary box polygon geometries
                                         |
                                         v
                       GeoJSON Grid FeatureCollection Output
```

---

### 3. Real World Example

In a **City Planning Heatmap Dashboard**:
*   A dashboard needs to show the distribution of schools and public facilities across a metropolitan area.
*   **Without Database Aggregations**: The server fetches all 50,000 facility coordinates, sending a heavy JSON payload over the network. The browser canvas lags while attempting to render all 50,000 markers.
*   **With Database Aggregations**: The server queries PostGIS to group coordinates into geohash cells at precision 6, returning a light GeoJSON grid containing only 200 polygon cells with pre-calculated counts, reducing network latency and browser load.

---

### 4. Why It Exists

*   **Network Optimization**: Transferring raw coordinate arrays for millions of points over HTTP is slow. Sending pre-aggregated grid cells reduces network payload sizes by over 95%.
*   **PostGIS Native Power**: PostGIS provides optimized geohash functions (`ST_GeoHash` and `ST_GeomFromGeoHash`) that execute spatial partitioning inside database index walks, avoiding external scripting overhead.

---

### 5. How It Works

#### 1. Geohash Encoding (`ST_GeoHash`)
`ST_GeoHash(geom, precision)` converts a geometry point into a base32 geohash string.
*   It operates directly on geography or geometry types (internally converting to WGS84 before encoding).

#### 2. Bounding Box Reconstruction (`ST_GeomFromGeoHash`)
`ST_GeomFromGeoHash(geohash_string)` takes a geohash string and returns a polygon geometry representing the rectangular bounding box boundaries of that geohash cell.

#### 3. SQL Aggregation Loop
By combining both functions in a single query, we group coordinates, count records in each cell, and compile cell polygon geometries:
```sql
SELECT 
  ST_GeoHash(geom, 6) as geohash,
  count(*)::integer as count,
  ST_AsGeoJSON(ST_GeomFromGeoHash(ST_GeoHash(geom, 6))) as bbox
FROM osm_pois
GROUP BY geohash;
```

---

### 6. Code Example

Our geohash density aggregator is built into [`route.ts`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/app/api/analytics/geohash/route.ts).

Here is the SQL query that executes spatial grouping and boundary cell compilation in PostGIS:

```sql
-- Group and count POIs inside geohash cells at precision 6 (approx 1.2km x 0.6km)
SELECT 
  -- 1. Encode coordinate to geohash code
  ST_GeoHash(geom, 6) as cell_code,
  -- 2. Aggregate count of points inside cell
  count(*) as total_points,
  -- 3. Rebuild bounding box polygon geometry
  ST_AsGeoJSON(ST_GeomFromGeoHash(ST_GeoHash(geom, 6))) as cell_geometry
FROM osm_pois
WHERE 
  geom IS NOT NULL
GROUP BY 
  cell_code
ORDER BY 
  total_points DESC;
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── app/
            └── api/
                └── analytics/
                    └── geohash/
                        └── route.ts # Executes database aggregations
```

---

### 8. Best Practices

*   **Ignore NULL geometries**: Always include `WHERE geom IS NOT NULL` in your SQL filters. If the table contains records with missing geometries, `ST_GeoHash` will throw an error or group them under a `NULL` key, corrupting results.
*   **Scale using indexes**: Create a B-Tree index on the calculated geohash string column to optimize grouping and search queries on large tables.

---

### 9. Common Mistakes

1.  **Omitting coordinate projections**: Running `ST_GeoHash` on non-WGS84 geometries (e.g. Web Mercator `EPSG:3857`). `ST_GeoHash` requires coordinates in geographic degrees (WGS84 `EPSG:4326`). Project geometries first: `ST_GeoHash(ST_Transform(geom, 4326), 6)`.
2.  **Feeding polygons to ST_GeoHash**: Trying to pass complex line or polygon geometries to `ST_GeoHash`. Geohash encoding is designed for point coordinates. For lines or polygons, compute the centroid first: `ST_GeoHash(ST_Centroid(geom), 6)`.

---

### 10. Performance Tips

*   **Pre-calculate Geohashes**: In large tables, store geohashes in a dedicated text column during data imports rather than calculating them dynamically during search queries.

---

### 11. Interview Questions

1.  **Explain the difference between ST_GeoHash and ST_GeomFromGeoHash.**
    *   *Answer*: `ST_GeoHash(geom, precision)` is an encoder. It takes a geographic point coordinate and converts it into a base32 geohash string. `ST_GeomFromGeoHash(geohash)` is a decoder. It takes a geohash string and returns a polygon geometry representing the rectangular bounding box bounds of that geohash cell.
2.  **Why do we group by ST_GeoHash in SQL rather than performing spatial joins with grid tables?**
    *   *Answer*: Joining points to a grid table using `ST_Intersects` requires executing $O(N \times M)$ spatial checks, which is slow for large datasets. Grouping by `ST_GeoHash` performs a standard SQL string grouping query, utilizing standard database B-Tree index walks. This avoids spatial calculations, executing queries in milliseconds.

---

### 12. Principal Engineer Notes

At global enterprise scale (like **Lyft surge aggregation**), density grids are cached in Redis.
Telemetry streams calculate geohashes on pings, incrementing cell counters in Redis using fast in-memory key mutations (e.g., `HINCRBY`), bypassing database write bottlenecks.

---

### 13. Homework

1.  **Centroid grouping**: Write a SQL query that groups building footprints (`osm_buildings`) by their geometric centroids and counts building density within geohash cells.
2.  **H3 vs Geohashes**: Analyze the geometric difference between H3 hexagonal grid cells and geohash rectangular bounding boxes.

---

### 14. Mini Project

Build a Node script that queries PostGIS to aggregate POIs by geohash, formats the records into a GeoJSON FeatureCollection, and saves it to a file.
