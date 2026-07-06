# Phase 3: PostGIS
## Lesson 3.3: Spatial Queries & Analysis

---

### 1. Concept

**Spatial Queries** enable the analysis of geographic data using relational operators. In standard SQL, you compare data using mathematical or textual operators (`=`, `>`, `LIKE`). In spatial SQL, you check spatial relationships:
*   Are these two zones overlapping?
*   Is this vehicle within 500 meters of the warehouse?
*   Which polygon boundary contains this GPS coordinate?

PostGIS provides hundreds of functions to perform these geometric validations, compliant with the OpenGIS Simple Features Specification for SQL.

---

### 2. Architecture

The following diagram maps the geometric concepts behind the core spatial operators:

```
    ST_Distance(A, B)                ST_Buffer(A, radius)               ST_Contains(A, B)
      Calculates the                      Creates a larger                    True if point B
   shortest distance between              polygon enclosing area             is completely inside
     geometries A and B                   within a metric offset             polygon geometry A

       +---+                                 /-------\                          +-------+
       | A |                                /  +---+  \                         | A     |
       +---+                               |   | A |   |                        |  +--+ |
         |                                 |   +---+   |                        |  | B| |
         | <--- distance                    \         /                         |  +--+ |
         v                                   \-------/                          +-------+
       +---+
       | B |
       +---+
```

---

### 3. Real World Example

Consider **Geofence Management** for shared micro-mobility (like Bird, Lime, or electric scooter operators):
1.  Cities establish "No Parking Zones" represented by Polygons.
2.  When a rider attempts to lock their scooter, the scooter transmits its current GPS point to the backend.
3.  The backend executes a query using `ST_Contains(zone.geom, scooter.geom)` against the `no_parking_zones` table in PostGIS.
4.  If it returns `true`, the system locks the scooter but issues a warning/fine for parking in a restricted geofenced area.

---

### 4. Why It Exists

Calculating spatial operations manually in code is extremely complex and slow.
*   **Ray Casting (Point-in-Polygon)** requires iterating through all vertices of a polygon. Doing this on the server for thousands of active delivery drivers and dozens of geofences saturates the CPU.
*   PostGIS compiles highly optimized C/C++ libraries (such as **GEOS** and **PROJ**) directly into the database engine.
*   By executing these calculations at the database level, we can leverage spatial indexes (GiST), returning results in milliseconds.

---

### 5. How It Works

#### Key Spatial Functions

1.  **`ST_Contains(geometry A, geometry B)`**
    *   Returns `true` if and only if no points of B lie in the exterior of A, and at least one point of the interior of B lies in the interior of A.
    *   *Analogy*: Is B completely inside A?
2.  **`ST_Intersects(geometry A, geometry B)`**
    *   Returns `true` if the geometries share any space together (i.e. their intersection is non-empty).
    *   *Analogy*: Do A and B touch or overlap?
3.  **`ST_Buffer(geometry A, double precision radius)`**
    *   Returns a geometry representing all points whose distance from this geometry is less than or equal to the radius.
    *   *Use case*: Generating a 50-meter safety radius around a chemical facility.
4.  **`ST_Distance(geometry A, geometry B)`**
    *   Returns the shortest 2D planar distance between two geometries in projection units.
    *   If geometries are in SRID 4326, we cast them: `ST_Distance(A::geography, B::geography)` to get the geodesic distance in meters.
5.  **`ST_DWithin(geometry A, geometry B, double precision distance)`**
    *   Returns `true` if the geometries are within the specified distance of one another.
    *   *Performance tip*: `ST_DWithin` leverages spatial indexes because it performs a bounding box check first, whereas using `ST_Distance(A, B) < distance` does not leverage the index efficiently.

---

### 6. Code Example

Here is the SQL schema and querying demonstrating delivery matching, geofencing, and proximity search operations:

```sql
-- Query 1: Find all geofence zones containing a specific coordinate (Geofence Match)
SELECT id, name, tags->>'type' as zone_type
FROM geofences
WHERE ST_Contains(geom, ST_SetSRID(ST_MakePoint(-122.4194, 37.7749), 4326));

-- Query 2: Find all POIs within a 5km radius of a coordinate, ordered by distance (Proximity Search)
SELECT 
    id, 
    name, 
    ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(-122.41, 37.77), 4326)::geography) as distance_meters
FROM pois
WHERE ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(-122.41, 37.77), 4326)::geography, 5000)
ORDER BY distance_meters ASC;

-- Query 3: Generate a 100-meter buffer polygon around a warehouse point and save as a new zone
-- Note: Buffer must be calculated using geography to input radius in meters, then cast back to geometry
CREATE TABLE warehouse_zones AS
SELECT 
    id, 
    name, 
    ST_Buffer(geom::geography, 100)::geometry as geom
FROM pois
WHERE id = 'warehouse-01';
```

---

### 7. Folder Structure

```
packages/
└── database/
    └── tests/
        └── postgis.test.ts # Tests executing ST_Contains, ST_DWithin, and ST_Distance
```

---

### 8. Best Practices

*   **Avoid ST_Distance for filtering**: Never write `WHERE ST_Distance(A, B) <= 1000`. This executes the distance math on every single row in the table, bypassing indexes. Instead, write `WHERE ST_DWithin(A, B, 1000)`.
*   **Enforce Winding Order**: For functions like `ST_Contains` or `ST_Within` to evaluate correctly, ensure outer polygons are CCW and inner holes are CW (RFC 7946).
*   **Correct SRID Matching**: Never mix SRIDs in the same function. Running `ST_Intersects(geom_4326, geom_3857)` will throw an error. Project one using `ST_Transform(geom, target_srid)` first.

---

### 9. Common Mistakes

1.  **Buffer on Degrees**: Running `ST_Buffer(geom_4326, 100)` on a WGS84 point. The database assumes the unit is degrees, and attempts to generate a buffer of **100 degrees** around the coordinate (which spans half the Earth!).
    *   *Fix*: Cast to geography first: `ST_Buffer(geom::geography, 100)::geometry`.
2.  **Using ST_Contains on Lines**: Attempting to use `ST_Contains` to check if a point lies on a LineString. Because line widths are mathematically zero, precision issues can cause this to return `false`. Use `ST_DWithin(line, point, 0.5)` instead.

---

### 10. Performance Tips

*   **Spatial Index Traversal Optimization**: For heavy geofence checks (e.g. matching 10,000 GPS coords per second against administrative boundaries), the polygon geometries contain thousands of nodes, slowing down the CPU. Pre-simplify detailed boundaries using `ST_SimplifyPreserveTopology(geom, tolerance)` during ingestion to reduce the coordinate count, keeping query execution times low.

---

### 11. Interview Questions

1.  **Why is `ST_DWithin` faster than checking `ST_Distance(...) < distance`?**
    *   *Answer*: `ST_DWithin` is index-compatible. It automatically generates a bounding box of size $2 \times \text{distance}$ around the search point and checks for overlaps using the `&&` operator first. This allows the GiST index to prune non-matching records before calculating any exact distances. `ST_Distance` lacks this filter step, forcing a full table scan.
2.  **What is the difference between `ST_Contains` and `ST_Covers`?**
    *   *Answer*: `ST_Contains` is strict; a point that lies exactly on the boundary line of a polygon is NOT considered "contained" by `ST_Contains`. `ST_Covers` is more relaxed; if the point lies on the boundary, `ST_Covers` still evaluates to `true`.

---

### 12. Principal Engineer Notes

#### Real-time Geofence Performance:
*   If you have a delivery platform checking if a driver is inside a zone on every GPS ping, executing database queries on every ping causes database CPU bottlenecks.
*   *Solution*: Implement **Bounding Box Cache** in your NestJS application. Cache the bounding boxes of geofences in Redis or local memory. When a GPS ping arrives, check if it's inside the cached BBOX using simple numeric checks first. Only if the ping falls inside the BBOX do you query PostGIS to perform the exact `ST_Contains` check.

---

### 13. Homework

1.  **SQL query challenge**: Write a SQL query that retrieves all points of interest (POIs) that intersect a 500-meter buffer around a specific road LineString.
2.  **Transformation math**: Write down the query to convert a geometry from EPSG:4326 (degrees) to EPSG:3857 (meters) using `ST_Transform`.

---

### 14. Mini Project

Create a Node script that simulates a vehicle driving along a coordinates path (LineString). At each step, query your PostGIS database to check:
1. If the vehicle is currently inside any active geofence zones.
2. The distance from the vehicle to the nearest active warehouse point.
Log the matches to the console.
