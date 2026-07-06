# Phase 9: Spatial Analytics & Geofencing
## Lesson 9.1: Spatial Clustering (DBSCAN vs K-Means vs Supercluster)

---

### 1. Concept

**Spatial Clustering** groups geographic coordinate points into distinct clusters based on their spatial proximity. This is essential for rendering maps (to prevent screen clutter when displaying thousands of markers) and for analyzing spatial density (e.g. identifying high-crime areas, dispatch hubs, or passenger demand zones).

The three primary spatial clustering algorithms are:
1.  **DBSCAN (Density-Based Spatial Clustering of Applications with Noise)** (PostGIS)
2.  **K-Means** (PostGIS)
3.  **Supercluster** (Client-side JavaScript)

---

### 2. Architecture

The following diagram maps the structural differences between these clustering strategies:

```
         [1. DBSCAN: Density Groups]             [2. K-Means: Fixed Centroids]            [3. Supercluster: Zoom Hierarchies]
                o   o   o                                  o     o                                  \       /
              o   [X]   o                               o    [X]    o                                \  o  /   (Zoom 10)
                o   o   o                                  o     o                                    |
                                                                                                     [20]      (Zoom 9)
           Outlier: o (Noise)                         (Centers pre-defined)                           |
```

---

### 3. Real World Example

If you are developing a **Ride-Hailing Heatmap Analytics Dashboard**:
*   **DBSCAN**: Used to locate high-density passenger pickup areas. Outlier pickups (e.g. a single passenger requesting a ride in a remote forest) are ignored as "noise".
*   **K-Means**: Used to locate the optimal positions for 5 central charging stations (`k=5`). The algorithm partitions the city into 5 regions, centering stations inside them.
*   **Supercluster**: Used to render 100,000 active drivers on a MapLibre map. As the dispatcher zooms out, drivers collapse into numbered circles (e.g. "50") to prevent rendering lag.

---

### 4. Why It Exists

*   **Render Performance**: Browsers cannot render 50,000 distinct marker elements smoothly. Grouping adjacent markers into singular cluster circles reduces the DOM workload to a few dozen elements.
*   **Insights Generation**: Unstructured points do not reveal patterns. Density clustering groups nodes into hotspots, allowing logistics managers to locate demand centers without manual classification.

---

### 5. How It Works

#### 1. DBSCAN
Density-Based Spatial Clustering of Applications with Noise. It requires two parameters: `eps` (maximum search distance between points) and `minpts` (minimum points required to form a cluster).
*   *Core Points*: Have $\ge \text{minpts}$ within `eps` radius.
*   *Border Points*: Have $< \text{minpts}$ within `eps` but are near a Core Point.
*   *Noise*: Any point that is neither Core nor Border.
*   *Strength*: Can identify complex, non-linear cluster shapes (like roads or rivers) and filters noise.

#### 2. K-Means
Partitions $N$ observations into $K$ clusters where each point belongs to the cluster with the nearest mean centroid.
*   *Parameters*: User must specify the exact number of clusters ($K$) beforehand.
*   *Weakness*: Forces every point into a cluster (even extreme outliers, which skew the centroid positions), and cannot detect irregular shapes.

#### 3. Supercluster
A fast, hierarchical JS clustering library optimized for maps. It constructs a 2D **K-D Tree** for each map zoom level, grouping points into grid quadrants on-the-fly during map panning and zooming.

---

### 6. Code Example

The DBSCAN algorithm execution is handled by our API endpoint inside [`route.ts`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/app/api/analytics/clusters/route.ts).

Here is the SQL syntax for running DBSCAN and K-Means calculations on POIs using PostGIS:

```sql
-- 1. PostGIS DBSCAN Clustering (Density-based)
-- Returns cluster_id starting at 0. Outliers return NULL.
SELECT 
  name, 
  ST_X(geom) as lon, 
  ST_Y(geom) as lat,
  ST_ClusterDBSCAN(geom, eps := 0.005, minpts := 2) OVER () as cluster_id
FROM osm_pois
WHERE name IS NOT NULL;

-- 2. PostGIS K-Means Clustering (Centroid-based)
-- Divides all points into exactly 5 clusters
SELECT 
  name, 
  ST_ClusterKMeans(geom, 5) OVER () as cluster_id
FROM osm_pois;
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
                    └── clusters/
                        └── route.ts # [NEW] DBSCAN query endpoint
```

---

### 8. Best Practices

*   **Unit Mismatches**: When running `ST_ClusterDBSCAN` on EPSG:4326 geometries, `eps` is evaluated in **coordinate degrees**, not meters. At $47^\circ$ latitude, $0.001$ degrees represents $\approx 80$ meters. If you need exact metric radii (e.g. 500m), cast the geometries to a local Projected CRS (like UTMEPSG:32632) before clustering.
*   **Coordinate Pre-filtering**: Never run DBSCAN on a global database in a single query. Always filter rows using spatial bounding box limits (`ST_MakeEnvelope`) matching the active map viewport first.

---

### 9. Common Mistakes

1.  **Arbitrary K-Means Selection**: Using K-Means clustering for hotspot analysis without checking if the data distribution is uniform, resulting in centroids being pulled away by remote outlier points.
2.  **Omitting Window functions**: Forgetting that `ST_ClusterDBSCAN` is a SQL window function and must include `OVER ()`, which triggers query compilation syntax errors.

---

### 10. Performance Tips

*   **Cluster Aggregation**: In read-heavy analytics platforms, pre-calculate clusters in a nightly batch job and write them to a static `poi_clusters` summary table, avoiding calculating DBSCAN partition matrices on every HTTP request.

---

### 11. Interview Questions

1.  **What are the two key parameters in DBSCAN and how do they impact the clustering results?**
    *   *Answer*: The two key parameters are `eps` (epsilon) and `minpts` (minimum points). `eps` defines the search radius around a point. `minpts` defines the minimum number of neighboring points within that radius required to establish a dense cluster core. Increasing `eps` makes clusters merge and grow larger, while increasing `minpts` filters out noise and yields smaller, denser clusters.
2.  **Why is K-Means unsuitable for identifying spatial density hotspots like crime zones or taxi drop-offs?**
    *   *Answer*: K-Means requires the developer to pre-define the exact number of clusters ($K$), which is unknown in density analysis. Furthermore, K-Means does not model "noise" and forces extreme outliers into the nearest cluster, skewing the centers of hotspots. Lastly, K-Means assumes spherical cluster distributions, failing to capture linear density patterns along roads or coastlines.

---

### 12. Principal Engineer Notes

At enterprise scale (like **Uber Heatmaps**), spatial density clustering uses hierarchical index grids (like **Uber H3** or **Google S2**).
Instead of calculating distances between points, coordinates are mapped to fixed hexagonal grid cells. Points are aggregated inside each hexagon, and adjacent hexagons with high counts are grouped, resolving density clusters globally in $\mathcal{O}(N)$ time.

---

### 13. Homework

1.  **DBSCAN validation**: Write a SQL script that groups DBSCAN results, returning the count of points and centroid coordinate of each cluster.
2.  **Distance calculations**: Convert a metric search radius of `200m` into coordinates degrees at latitude 47 degrees North.

---

### 14. Mini Project

Build a React dashboard that fetches DBSCAN cluster results from `/api/analytics/clusters` and draws them on MapLibre using color-coded nodes.
