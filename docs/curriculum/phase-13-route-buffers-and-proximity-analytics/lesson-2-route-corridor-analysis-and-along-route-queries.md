# Phase 13: Route Buffers & Proximity Analytics
## Lesson 13.2: Route Corridor Analysis & Along-Route Queries

---

### 1. Concept

**Route Corridor Analysis** identifies geographic points of interest (POIs) that are located along a travel route corridor. Rather than searching using simple polygon overlays (which require generating complex buffer polygons first), high-performance GIS platforms use **`ST_DWithin`** to execute proximity searches, leveraging spatial indexes to filter POIs in milliseconds.

---

### 2. Architecture

The following diagram maps the proximity search logic comparing buffer polygon intersections and index-accelerated `ST_DWithin` lookups:

```
    [1. Buffer-Intersection Join: Slow]              [2. ST_DWithin Index Join: Fast]
    
       Route Line -> [ST_Buffer] -> Polygon              Route Line -----------------
                                      |                                       | (GiST Index Range)
                                      v                                       v
                             [ST_Intersects]                          [ST_DWithin Match]
                                      |                                       |
                                      v                                       v
                               Matching POIs                            Matching POIs
```

---

### 3. Real World Example

In an **EV Charging Route Planner** (like Tesla Nav or A Better Routeplanner):
*   To plan charging stops, the nav system must locate fast-charging stations within 300 meters of the calculated route path.
*   **Without Corridor Analysis**: The system must run radial queries at every coordinate node, executing hundreds of duplicate queries.
*   **With Corridor Analysis**: The engine queries all POIs that are within 300 meters of the route LineString using a single `ST_DWithin` join, displaying charging stops on the map.

---

### 4. Why It Exists

*   **Dijkstra Limits**: Standard routing algorithms (OSRM, Valhalla) calculate path grids but do not know about adjacent amenities.
*   **GiST Index Integration**: Spatial database tables (`osm_pois`) contain millions of records. `ST_DWithin` utilizes the spatial GiST index to quickly find records within a distance threshold, bypassing slow full-table scans.

---

### 5. How It Works

#### Proximity Matcher (`ST_DWithin`)
The `ST_DWithin` operator returns `true` if the minimum distance between two geometries is less than or equal to the specified threshold:
`ST_DWithin(geom1::geography, geom2::geography, distance_meters)`
*   It operates directly on geography inputs.
*   Instead of generating intermediate buffer polygon geometries, it performs bounding-box index walks, filtering records efficiently.

#### Distance Calculations (`ST_Distance`)
To return the exact offset distance (how many meters a POI is located away from the highway segment), we use `ST_Distance(geom1::geography, geom2::geography)`. This returns values in meters when using geography types.

---

### 6. Code Example

Our along-route POIs finder is built into [`route.ts`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/app/api/analytics/proximity/route.ts).

Here is the SQL query that executes index-assisted proximity joins:

```sql
-- Find POI amenities within 150 meters along a route LineString path
SELECT 
  name,
  amenity,
  -- 1. Compute exact distance from route in meters
  round(ST_Distance(geom::geography, ST_GeomFromText('LINESTRING(9.521 47.161, 9.523 47.162, 9.525 47.163)', 4326)::geography)::numeric, 1) as distance_meters
FROM osm_pois
WHERE 
  -- 2. Execute index-accelerated proximity search
  ST_DWithin(
    geom::geography, 
    ST_GeomFromText('LINESTRING(9.521 47.161, 9.523 47.162, 9.525 47.163)', 4326)::geography, 
    150.0 -- Proximity threshold in meters
  )
ORDER BY distance_meters ASC;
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
                    └── proximity/
                        └── route.ts # Executes ST_DWithin SQL queries
```

---

### 8. Best Practices

*   **Specify a sensible search limit**: Route corridors can be long (e.g. 500 km). Running a proximity search with a wide buffer (e.g., 5 km) on a long route will return thousands of POIs, overloading the API. Limit the buffer width ($\le 500$ meters) and set a record limit (`LIMIT 100`) to keep queries fast.
*   **Create functional indexes**: Since we frequently cast the `geom` column to `geography` for `ST_DWithin` checks, we can create a functional index to speed up lookups:
    `CREATE INDEX idx_osm_pois_geom_geog ON osm_pois USING gist ((geom::geography));`

---

### 9. Common Mistakes

1.  **Sorting before filtering**: Sorting the entire POIs table using `ORDER BY ST_Distance(geom, route)` without a `ST_DWithin` filter. This triggers a full table scan and calculates distances for every POI in the database, causing severe bottlenecks.
2.  **Using ST_Buffer for search joins**: Generating the buffer polygon first and joining using `ST_Intersects`. This is slower than using `ST_DWithin`, which avoids generating intermediate geometries.

---

### 10. Performance Tips

*   **Functional Indexing**: Use functional indexing (`CREATE INDEX ... ON ... USING gist ((geom::geography))`) to index the geography cast directly, preventing dynamic conversions during queries.

---

### 11. Interview Questions

1.  **Why is ST_DWithin faster than checking ST_Distance <= threshold?**
    *   *Answer*: `ST_Distance(geom1, geom2) <= threshold` cannot leverage spatial indexes because it evaluates the distance for every row in the table before applying the filter. `ST_DWithin` is an index-compatible operator. It expands the bounding box of the query geometry by the distance threshold, walks the GiST index to locate overlapping bounding boxes, and performs exact distance checks on only the remaining candidates.
2.  **How do you optimize a query that finds EV chargers along a 300-kilometer route path?**
    *   *Answer*: 
        1. Simplify the 300km route LineString using `ST_Simplify` to reduce vertex counts.
        2. Set a narrow buffer (e.g. 200 meters) and query using `ST_DWithin` with geography casts.
        3. Ensure a functional index exists on `(geom::geography)`.
        4. Set a record limit (`LIMIT 100`) to prevent returning too many records.

---

### 12. Principal Engineer Notes

At global fleet shipping scale, corridor analytics use pre-calculated path indices.
Routes are converted to H3 hexagon indexes, and POIs are indexed by H3. Proximity searches are executed by looking up the set of POIs that share the same H3 indexes along the route path, avoiding complex spatial distance checks.

---

### 13. Homework

1.  **Queries comparison**: Compare execution times of an along-route search using `ST_Buffer + ST_Intersects` versus `ST_DWithin`.
2.  **Indexing**: Write the SQL script to compile a functional GiST index on the geography representation of the `osm_pois` table.

---

### 14. Mini Project

Build a Node script that queries your PostGIS database to find cafes within 200 meters of a drawn route, outputting the results as a clean list sorted by distance.
