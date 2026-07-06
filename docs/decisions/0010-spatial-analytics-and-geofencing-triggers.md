# ADR-0010: Spatial Analytics & Geofencing Triggers

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To build Fleet Tracking and Geofence Management systems, we need:
1.  **Spatial Clustering**: Grouping thousands of POIs or coordinates into density groups to avoid map rendering lag and analyze location distribution.
2.  **Geofencing Intersections**: Detecting if a vehicle point lies inside a delivery zone instantly.
3.  **Real-Time Trigger Handlers**: Passing coordinate inputs to check containment across drawn boundaries.

---

## 2. Options Considered

### Option A: Client-Side Supercluster / Turf.js
*   **Summary**: Fetch all database POI nodes to the browser, and run Turf/Supercluster in the React main thread.
*   **Pros**: Instantaneous rendering transitions on zoom level adjustments.
*   **Cons**: High bandwidth usage. Transferring hundreds of thousands of POI nodes from the server to the client blocks the browser main thread and causes UI frame drops during processing.

### Option B: PostGIS DBSCAN Clustering and SQL Spatial Containment (Selected)
*   **Summary**: Execute DBSCAN (`ST_ClusterDBSCAN`) and point containment checks (`ST_Contains`) directly in PostgreSQL.
*   **Pros**:
    *   **Low Bandwidth**: The database does the heavy spatial math and returns only the clustered results, keeping client-side payloads small.
    *   **Advanced Clustering**: DBSCAN identifies dense groups and filters out sparse outlier points (noise), yielding cleaner distributions than K-Means.
    *   **Index Acceleration**: Spatial containment checks use the GiST polygon indices, completing containment evaluations in microseconds.
*   **Cons**: Dynamic cluster recalculation requires database hits when parameters change.

---

## 3. Decision

We chose **Option B (PostGIS DBSCAN and Spatial Containment)**. It leverages the mathematical strength of PostGIS and spatial indexes, keeping client CPU footprints minimal.

---

## 4. DBSCAN Clustering Flow

```
   Raw POI Geometries ===> ST_ClusterDBSCAN(geom, eps, minpts) OVER ()
                                       |
             /-------------------------+-------------------------\
            /                          |                          \
     [Cluster ID: 0]            [Cluster ID: 1]           [Cluster ID: NULL]
      (Dense Group A)            (Dense Group B)               (Outliers)
```

---

## 5. Security & Verification Impact

*   **Security**: Geofence checks use parameterized queries to secure coordinates inputs against SQL injection.
*   **Verification**: We draw a geofence on the MapLibre canvas, click inside it, and verify that the containment endpoint detects the boundary and returns correct intersection tags.
