# Phase 11: Fleet Tracking & Telemetry
## Lesson 11.1: Telemetry Pipelines, Snapping & Dead Reckoning

---

### 1. Concept

A **Telemetry Pipeline** ingestion stream parses real-time coordinates reported by GPS sensors mounted on active vehicle fleets. Due to urban canyons, foliage blockages, and sensor inaccuracies, raw GPS coordinates suffer from **GPS Drift** (wobbling away from the road).

To resolve this, geoprocessors run **Map Snapping** (or Map Matching) algorithms to bind coordinates to the mathematically closest points on actual road network segments (`osm_roads`) in real-time.

---

### 2. Architecture

The following diagram maps the coordinate snapping path correction:

```
      Raw Drifting Coordinates (GPS)               Snapped Path (PostGIS ST_ClosestPoint)
              o (Drift 1)                                   |
                                                            |----> snapped point
                      o (Drift 2)                           |
                                                            |
            [Street Line Segment]                     [Street Line Segment]
```

---

### 3. Real World Example

In a **Logistics Dispatch Feed** (like FedEx or DHL):
*   A delivery truck is driving down a narrow street flanked by tall buildings. Its GPS receiver reports coordinates that float 15 meters inside building structures.
*   **Without Snapping**: The dispatcher map shows the truck driving through the roofs of residential homes, generating confusing routes.
*   **With Snapping**: The telemetry engine pulls the closest road segment using a KNN search and moves the truck icon to the road line, maintaining map visual credibility.

---

### 4. Why It Exists

*   **GPS Limits**: Standard mobile GPS receivers are accurate to $\approx 5-10$ meters in open air. In urban centers, multipath reflections increase error bounds to over 30 meters.
*   **Routing snaps**: If you compute routes using OSRM using unsnapped coordinates, the router snaps nodes to adjacent parallel streets, generating incorrect driving directions. Snapping to correct roads is a required pre-step.

---

### 5. How It Works

#### 1. Spatial KNN Search
We use the `<->` index operator to quickly find the closest road geometry within a bounding box limit (e.g. `ST_Expand(target, 0.002)` represents $\approx 220$ meters):
```sql
ORDER BY geom <-> target_point LIMIT 1
```

#### 2. Closest Point Calculation (`ST_ClosestPoint`)
The closest road segment is represented as a 2D LineString. To find the exact coordinate on the line that minimizes distance to the GPS point:
*   `ST_ClosestPoint(line, point)` returns the 2D coordinate point on the line segment closest to the input point, effectively dropping a perpendicular line from the point to the road.

#### 3. Dead Reckoning
If a vehicle enters a tunnel and loses GPS signal, the tracker estimates positions using **Dead Reckoning**: multiplying the last known snapped position and direction vector by the vehicle's speed, estimating progress along the road segment until a fresh GPS ping is received.

---

### 6. Code Example

Our telemetry snapping solver is implemented inside [`route.ts`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/app/api/telemetry/route.ts).

Here is the SQL schema query that executes closest-road snapping in PostGIS:

```sql
-- Snap Coordinate Point(9.52184, 47.16125) to the nearest road line segment
SELECT 
  name as road_name,
  highway,
  -- 1. Compute exact closest coordinates on road geometry line
  ST_X(ST_ClosestPoint(geom, ST_SetSRID(ST_MakePoint(9.52184, 47.16125), 4326))) as snapped_lon,
  ST_Y(ST_ClosestPoint(geom, ST_SetSRID(ST_MakePoint(9.52184, 47.16125), 4326))) as snapped_lat,
  -- 2. Compute exact distance deviation in meters
  ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(9.52184, 47.16125), 4326)::geography) as deviation_meters
FROM osm_roads
-- Bounding box pre-filter for performance
WHERE geom && ST_Expand(ST_SetSRID(ST_MakePoint(9.52184, 47.16125), 4326), 0.002)
-- GiST-assisted index walk
ORDER BY geom <-> ST_SetSRID(ST_MakePoint(9.52184, 47.16125), 4326)
LIMIT 1;
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── app/
            └── api/
                └── telemetry/
                    └── route.ts # [NEW] Handles telemetry snap requests
```

---

### 8. Best Practices

*   **Restrict search radius**: Set a strict distance limit (e.g. `deviation_meters <= 50.0`). If a GPS point deviates by more than 50 meters, the vehicle may be parked off-road or traveling down a new street missing from OSM. In this case, preserve the raw coordinates instead of snapping to distant roads.
*   **Track Heading Vectors**: Compare the vehicle's heading vector (direction of travel) with the road direction vector. If a highway has a parallel service road, snapping to the wrong segment is avoided by choosing the road whose direction vector matches the vehicle's heading.

---

### 9. Common Mistakes

1.  **Snapping to overpasses**: Snapping a vehicle driving on local streets under a bridge to the highway overpass geometry due to geographic coordinate overlapping. Snapping must check heading vectors and speed (vehicles on overpasses travel faster than on residential roads).
2.  **Using ST_Distance for sorting**: Sorting road candidates using `ORDER BY ST_Distance(geom, target)` which triggers full table scans on every telemetry ping. Use `geom <-> target` inside `ORDER BY` to utilize the spatial GiST index.

---

### 10. Performance Tips

*   **Snapping Cache**: Cache the last matched road segment ID for each active vehicle. On subsequent pings, test if the coordinate is still within the same road's buffer before executing a search query across the entire roads table, raising database performance.

---

### 11. Interview Questions

1.  **How does ST_ClosestPoint differ from ST_Centroid when working with road geometries?**
    *   *Answer*: `ST_Centroid` calculates the geometric center of gravity of the line segment, returning a single static point regardless of the vehicle's position. `ST_ClosestPoint(line, target)` computes the exact coordinate on the line segment that is mathematically closest to the drifting target coordinate, adapting dynamically as the vehicle moves.
2.  **What is the role of heading vectors in resolving map matching ambiguities?**
    *   *Answer*: Ambiguities occur when two parallel roads (e.g., a highway and an adjacent side street) are close to each other. By comparing the heading vector of the vehicle (direction computed from consecutive pings) with the direction vectors of both roads, the snapping engine selects the segment that aligns with the vehicle's heading, preventing incorrect snapping jumps.

---

### 12. Principal Engineer Notes

At global fleet scale (like **Tesla Telemetry** or **Uber Real-time Matcher**), map matching uses Hidden Markov Models (HMM).
Instead of evaluating pings individually, the system analyzes a window of consecutive coordinates (e.g., 5 pings). It calculates transition probabilities between candidate road sequences, selecting the path that maintains road connectivity logic, avoiding teleportation between highways.

---

### 13. Homework

1.  **Ambiguity resolution**: Write a SQL check query that returns the nearest road name and validates if the vehicle's bearing is within 30 degrees of the road's heading vector.
2.  **Dead reckoning math**: Calculate the estimated position offset of a vehicle traveling at 50 km/h after losing GPS signal for 6 seconds.

---

### 14. Mini Project

Build a Node script that reads drifting coordinate arrays from a JSON file, queries PostGIS to snap them, and outputs a clean GeoJSON LineString of the snapped path.
