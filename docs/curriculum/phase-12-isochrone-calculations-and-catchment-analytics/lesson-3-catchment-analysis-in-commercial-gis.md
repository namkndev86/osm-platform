# Phase 12: Isochrone Calculations & Catchment Analytics
## Lesson 12.3: Catchment Analysis in Commercial GIS

---

### 1. Concept

**Catchment Analysis** evaluates the demographic, commercial, or physical reach of a location based on geographic access. Once an isochrone reachability polygon is generated, commercial GIS engines run **Spatial Intersections** to calculate metrics within the zone, such as counting POIs, population density, or road lengths.

---

### 2. Architecture

The following diagram maps the catchment join workflow:

```
                            Isochrone Reachability Polygon
                                           |
                                           v
                       [PostGIS Spatial Join (ST_Intersects)]
                                           |
                                /----------+----------\
                               /                       \
                     osm_pois Table             osm_buildings Table
                    * Restaurants count        * Customer counts
                    * Office counts            * Residential counts
                               \                       /
                                \---------------------/
                                           |
                                           v
                                Aggregated Dashboard Statistics
```

---

### 3. Real World Example

In a **Real Estate Platform** (like Zillow or Redfin):
*   A buyer wants to purchase a home and requires that at least 5 cafes and 2 supermarkets are within a 10-minute walk.
*   **Without Catchment Analysis**: The site displays distance metrics that ignore obstacles (e.g. counting a cafe that is close on the map but separated by a train line with no pedestrian crossing).
*   **With Catchment Analysis**: The platform computes a 10-minute walking isochrone from the property coordinate, performs a spatial join (`ST_Intersects`) on the POIs table, and filters for matching amenities, providing a realistic assessment of walkability.

---

### 4. Why It Exists

*   **Commercial Site Selection**: Companies (like Starbucks or McDonald's) use catchment analysis to evaluate potential store locations. They analyze how many competitor stores and potential customers fall within a 5-minute drive isochrone of a candidate site.
*   **Service Level Agreements (SLA)**: Emergency response networks (fire, police, ambulance) use catchment analysis to ensure that every household is within an 8-minute travel isochrone of at least one station.

---

### 5. How It Works

#### 1. Isochrone Generation
Calculate the travel boundary polygon from the target coordinate using our OSRM and PostGIS pipeline.

#### 2. Spatial Intersection Join
Query tables (e.g. `osm_pois` or custom customer datasets) to isolate records that fall within the isochrone polygon:
```sql
SELECT count(*), amenity 
FROM osm_pois 
WHERE ST_Intersects(geom, isochrone_polygon_geom)
GROUP BY amenity;
```
*   `ST_Intersects(geom1, geom2)`: Returns `true` if the geometries share any space. It uses the spatial GiST index to filter matching records in milliseconds.

---

### 6. Code Example

Here is a SQL query showing how to run a commercial catchment query in PostGIS, counting POIs within an isochrone polygon:

```sql
-- Count POI amenities within a 5-minute isochrone coverage polygon
SELECT 
  amenity,
  count(*) as total_count
FROM osm_pois
WHERE 
  -- 1. Bounding box pre-filter
  geom && ST_GeomFromText('POLYGON((9.515 47.160, 9.525 47.160, 9.525 47.165, 9.515 47.165, 9.515 47.160))', 4326)
  AND
  -- 2. Exact intersection join
  ST_Intersects(
    geom, 
    ST_GeomFromText('POLYGON((9.515 47.160, 9.525 47.160, 9.525 47.165, 9.515 47.165, 9.515 47.160))', 4326)
  )
GROUP BY amenity
ORDER BY total_count DESC;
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
                    └── isochrone/
                        └── route.ts # Isochrone boundary calculations
```

---

### 8. Best Practices

*   **Pre-filter using Bounding Box**: When querying large datasets, always evaluate bounding box overlap (`&&`) before running exact intersection checks (`ST_Intersects`) in SQL to ensure PostGIS spatial indexes are fully utilized.
*   **Segment by category**: Group catchment metrics by category (e.g., separating food options from schools) to help users make informed decisions.

---

### 9. Common Mistakes

1.  **Running intersections without indexes**: Failing to compile spatial GiST indexes on the geometry columns of target tables. This forces PostGIS to scan all records in the table, degrading query performance from milliseconds to minutes.
2.  **Overestimating reachability**: Generating catchment metrics using Euclidean buffers (circles). This can include customers who are physically close to a store but separated by barriers, leading to inaccurate market assessments.

---

### 10. Performance Tips

*   **Polygon Simplification**: Simplify the boundary isochrone geometry (using `ST_Simplify`) before running spatial join intersections. Reducing the polygon's vertex count speeds up `ST_Intersects` checks significantly.

---

### 11. Interview Questions

1.  **How do spatial joins (ST_Intersects) leverage GiST indexes to optimize catchment queries?**
    *   *Answer*: GiST (Generalized Search Tree) indexes partition geographic space into a hierarchy of bounding boxes. When `ST_Intersects` is evaluated, the index pre-filters candidate records by identifying which geometries have bounding boxes that overlap with the query polygon's bounding box. This excludes the majority of records in the database, allowing PostGIS to perform exact intersection checks on only the remaining candidates.
2.  **Explain the business significance of choosing network isochrones over Euclidean buffers for commercial catchment analysis.**
    *   *Answer*: Euclidean buffers assume travel occurs in a straight line, ignoring physical obstacles and the structure of the road network. Network isochrones calculate travel bounds using actual street configurations and speed limits. Choosing isochrones ensures that catchment metrics (such as customer reach or competitor counts) reflect actual accessibility, preventing inaccurate site selections.

---

### 12. Principal Engineer Notes

At global logistics scale (like **FedEx depot sizing**), catchment boundaries are computed for multiple travel windows (e.g., 10, 20, and 30 minutes).
The resulting polygons are used to balance shipping volumes across depots and identify areas with service gaps.

---

### 13. Homework

1.  **Catchment query**: Write a SQL query that counts building footprints (`osm_buildings`) within a custom polygon geofence.
2.  **Demographics analysis**: Explain how census tract shapes can be integrated with isochrones to estimate the population count within a catchment zone.

---

### 14. Mini Project

Build a Node script that takes an isochrone polygon GeoJSON and returns a list of all supermarkets (`shop = 'supermarket'`) that fall inside the zone.
