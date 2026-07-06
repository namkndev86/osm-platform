# Phase 3: PostGIS
## Lesson 3.1: Spatial Databases & Data Types (Geometry vs Geography)

---

### 1. Concept

A **Spatial Database** extends a traditional relational database (like PostgreSQL) to support storing, indexing, and querying geographical data objects. The standard tool for PostgreSQL is **PostGIS**, a powerful open-source extension that complies with the Open Geospatial Consortium (OGC) Simple Features Specification.

PostGIS introduces two primary spatial data types:
1.  **Geometry**: Represents features on a flat, two-dimensional Cartesian plane. Calculations (such as distances, lengths, and areas) are performed using Euclidean planar geometry.
2.  **Geography**: Represents features on a three-dimensional curved surface approximating the ellipsoidal Earth. Calculations are performed using geodetic trigonometry on the WGS-84 ellipsoid.

---

### 2. Architecture

The following diagram shows the logical difference in projection and calculations between Geometry and Geography:

```
                  PHYSICAL REALITY: Oblate Spheroid (Earth)
                                      |
             /-------------------------------------------------\
            /                                                   \
           v                                                     v
   GEOMETRY TYPE (Planar)                               GEOGRAPHY TYPE (Geodetic)
   * Projects 3D to 2D plane (e.g. SRID 3857)          * Preserves 3D ellipsoidal curves
   * Cartesian Math: ST_Distance is Euclidean           * Geodetic Math: ST_Distance is Geodesic
   * Fast, low CPU overhead                             * High precision, high CPU overhead
   * Axis: Flat (X, Y) grid                             * Axis: Angular (Lon, Lat) degrees
```

---

### 3. Real World Example

Suppose you are developing a **Real Estate Map** or **Store Locator** search.
*   **Geometry**: You store property locations using `geometry(Point, 4326)`. When rendering pins on a map or checking boundaries, planar geometry is lightning fast, keeping query response under 5 milliseconds.
*   **Geography**: If you need to calculate the precise distance of a high-speed drone route or international cargo flight traversing thousands of miles, you cast these geometry fields to `geography` during distance calculations to eliminate planar projection distortions.

---

### 4. Why It Exists

Standard databases cannot index spatial data. A traditional database index (B-Tree) is one-dimensional; it can index values that are greater than or less than one another.
Geographical coordinates are two-dimensional ($X$ and $Y$ / Longitude and Latitude). A point can be north, south, east, or west of another point.
PostGIS introduces **Spatial Types** and custom **GiST Indexes** to allow index-lookup queries across two-dimensional spatial intersections (such as finding all rows inside a bounding polygon).

---

### 5. How It Works

#### SRID (Spatial Reference Identifier)
Every geometry has an SRID that links it to a coordinate system:
*   **SRID 4326**: WGS 84 Geographic. Units are in angular degrees (Longitude: $[-180, 180]$, Latitude: $[-90, 90]$).
*   **SRID 3857**: Web Mercator Projected. Units are in flat meters.
*   **SRID 0**: Unknown/Unspecified coordinate system. *Never use this in production.*

#### Geometry vs. Geography Type Details

| Feature | Geometry Type | Geography Type |
| :--- | :--- | :--- |
| **Coordinate representation** | Cartesian (flat plane) | Geodetic (curved ellipsoid) |
| **Units** | Determined by SRID (degrees for 4326, meters for 3857) | Always in metric meters |
| **Calculation Speed** | Extremely Fast ($O(\text{vertex count})$) | Slower (requires complex ellipsoidal equations) |
| **Function Support** | 100% of PostGIS functions (clipping, buffers) | Limited subset of PostGIS functions |
| **Storage Overhead** | Lower (8 bytes per vertex coordinate) | Slightly higher due to geodetic markers |

---

### 6. Code Example

Here is the DDL (Data Definition Language) SQL for initializing PostGIS extensions, creating tables, registering spatial columns, and implementing constraints:

```sql
-- Step 1: Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- Step 2: Create points table using standard geometry types
CREATE TABLE IF NOT EXISTS pois (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    -- Store as Geometry, WGS84 (SRID 4326)
    geom GEOMETRY(Point, 4326) NOT NULL
);

-- Step 3: Create boundaries table using geometry polygons
CREATE TABLE IF NOT EXISTS service_zones (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    geom GEOMETRY(Polygon, 4326) NOT NULL
);

-- Step 4: Spatial Insertion examples (Lon/Lat order)
INSERT INTO pois (name, geom) 
VALUES ('GIS Central Hub', ST_SetSRID(ST_MakePoint(-122.4194, 37.7749), 4326));
```

---

### 7. Folder Structure

Spatial database configurations and schema DDL scripts belong in our database schema packages:

```
packages/
└── database/
    ├── docker-compose.yml  # Local PostGIS setup
    ├── src/
    │   ├── schema.sql      # Database migrations
    │   ├── client.ts       # Database client pool
    │   └── index.ts
    └── tests/
        └── postgis.test.ts # Integration tests
```

---

### 8. Best Practices

*   **Enforce Type and SRID**: Always specify the geometry type and SRID when declaring columns: `geom GEOMETRY(Point, 4326)`. Declaring it as raw `GEOMETRY` allows inserting mismatched coordinates (like 3857 meters and 4326 degrees in the same column), which breaks indices.
*   **On-Demand Casting**: For general systems, store coordinates as `GEOMETRY(..., 4326)`. Cast to `GEOGRAPHY` on-demand in query expressions (e.g. `geom::geography`) only when metric distance calculations are required. This preserves the speed and function coverage of the geometry type.
*   **Coordinate Order**: Always use `ST_MakePoint(longitude, latitude)` inside SQL. PostGIS strictly expects `[X, Y]` which maps to `[Longitude, Latitude]`.

---

### 9. Common Mistakes

1.  **Measuring Geometry 4326 in Meters**: Running `ST_Distance(geom1, geom2)` on two geometries with SRID 4326 and expecting meters. PostGIS does not check the SRID units during direct geometry math; it performs Euclidean planar calculations on the numbers. The returned result is in **angular degrees**, which is meaningless for distance checks.
    *   *Fix*: Cast to geography: `ST_Distance(geom1::geography, geom2::geography)`.
2.  **Swapping Longitude and Latitude**: Inserting points as `ST_MakePoint(lat, lon)`. This places your coordinates in the wrong hemisphere or crashes with out-of-range latitude exceptions.

---

### 10. Performance Tips

*   **Pre-computed Geography Index**: If your application performs millions of metric distance queries (such as matching riders to nearby drivers), do not cast geometries to geography on-the-fly (`WHERE geom::geography ...`). This bypasses the GiST index, causing a full table scan. Instead, define a functional index directly on the geography cast:
    ```sql
    CREATE INDEX idx_pois_geog_index ON pois USING gist((geom::geography));
    ```

---

### 11. Interview Questions

1.  **What happens if you run a distance query between two points in SRID 4326 using ST_Distance?**
    *   *Answer*: The query computes the straight-line distance on a flat grid where the $X$-axis is longitude degrees and the $Y$-axis is latitude degrees. The returned value is in angular degrees. This distance is highly distorted because degrees of longitude shrink as you move away from the equator.
2.  **When should you choose the Geography type over Geometry?**
    *   *Answer*: You should use the Geography type directly when your data covers a massive continental or global scale, and your queries are primarily simple proximity lookups (like finding features within $N$ meters of a coordinate), and you do not need complex polygon manipulations like intersection clipping or buffer calculations.

---

### 12. Principal Engineer Notes

#### Spatial Databases at Enterprise Scale:
*   Companies like **Uber** do not write raw geometry casts in spatial queries during hot paths. They use H3 indexes to group coordinates into integers, routing requests directly to in-memory key-value databases (Redis).
*   For search and analytics, PostgreSQL connection pools can become saturated by heavy spatial calculations. It is standard to separate the transactional database (PostgreSQL) from the spatial analytics engine (using ClickHouse with H3 or DuckDB for fast spatial aggregation).

---

### 13. Homework

1.  **SQL Exercise**: Write a SQL script that creates a table with a geometry point column and inserts 3 locations. Write a query to select the distance between each point in meters by casting to geography.
2.  **Constraint Check**: Prove that attempting to insert a Point with SRID 3857 into a column declared as `geom GEOMETRY(Point, 4326)` raises an execution exception.

---

### 14. Mini Project

Create a Node script that connects to your local PostGIS instance, creates a schema, inserts 100 random coordinate points around your city, and logs the execution time comparing a geometry distance query versus a geography distance query.
