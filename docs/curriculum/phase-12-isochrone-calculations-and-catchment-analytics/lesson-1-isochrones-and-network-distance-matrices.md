# Phase 12: Isochrone Calculations & Catchment Analytics
## Lesson 12.1: Isochrones & Network Distance Matrices

---

### 1. Concept

An **Isochrone** is a contour line representing points of equal travel time from a starting location. In modern GIS, rather than drawing circles (Euclidean distance buffers which ignore barriers like rivers, mountains, or street networks), we compute network distance values. This is achieved using a **Network Distance Matrix** (an table of durations between origin and destination points).

---

### 2. Architecture

The following diagram maps the isochrone generation logic:

```
                         Origin Coordinate Point
                                    |
            /-----------------------+-----------------------\
           /                        |                        \
     Bearing 0°                 Bearing 90°               Bearing 180°
    * Dest: (x1, y1)           * Dest: (x2, y2)          * Dest: (x3, y3)
           |                        |                        |
           v                        v                        v
    [Query OSRM Table API: fetch travel times from center to candidates]
                                    |
                                    v
                       Filter Reachable Points:
                      [duration <= Max Duration]
                                    |
                                    v
                      Assemble Concave Boundary
```

---

### 3. Real World Example

In a **Food Delivery App** (like UberEats or GrubHub):
*   To set a restaurant's maximum delivery perimeter, simple radius checks (e.g. 5 km) include areas across a wide river that take 30 minutes to cross via the nearest bridge.
*   **Without Isochrones**: Customers order food and get cold meals due to bridge crossing delays.
*   **With Isochrones**: The backend generates a 10-minute driving isochrone polygon. The restaurant delivery boundary hugs the riverbanks and extends only across the bridge, preventing cold food delivery.

---

### 4. Why It Exists

*   **Network Barriers**: Euclidean buffers (circles) fail in cities containing major dividers like highways, rivers, railway tracks, or one-way street loops.
*   **Matrix Optimization**: Running OSRM route queries individually for 100 points takes 100 separate requests, causing CPU bottlenecks. OSRM's **Table API** returns all durations in a single query by reusing search trees.

---

### 5. How It Works

#### OSRM Table API
OSRM exposes a `/table` endpoint. Given a list of coordinates, it returns a 2D matrix of travel durations (in seconds) or distances (in meters) between all points:
`GET /table/v1/driving/start_lon,start_lat;dest1_lon,dest1_lat;dest2_lon,dest2_lat?sources=0`
*   `sources=0`: Restricts the calculation to only compute paths *from* index 0 (our starting coordinate) to all other coordinates, returning a $1 \times N$ matrix.

#### Grid Generation
We project candidate points outward radially:
*   Use bearings from $0^\circ$ to $350^\circ$ spaced at $10^\circ$ intervals.
*   For each bearing, calculate points at incremental geographic distances (e.g. $0.005$ to $0.020$ degrees).
*   Filter coordinates whose duration returns lower than our target threshold (e.g., $\le 300$ seconds).

---

### 6. Code Example

Our OSRM Table resolver is implemented inside [`route.ts`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/app/api/analytics/isochrone/route.ts).

Here is a Node.js implementation querying OSRM's table endpoint:

```typescript
const OSRM_URL = 'http://localhost:5000';

async function fetchTravelTimes(
  origin: [number, number],
  destinations: [number, number][]
): Promise<number[]> {
  // Format coordinate string list: origin;dest1;dest2;...
  const coordsString = [origin, ...destinations]
    .map(([lon, lat]) => `${lon},${lat}`)
    .join(';');

  // Query durations from source index 0 (origin) to all destinations
  const url = `${OSRM_URL}/table/v1/driving/${coordsString}?sources=0`;
  const res = await fetch(url);
  const data: any = await res.json();

  if (!data.durations || data.durations.length === 0) {
    throw new Error('OSRM Table computation failed');
  }

  // Returns array: [0, duration_to_dest1, duration_to_dest2, ...]
  return data.durations[0];
}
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
                        └── route.ts # [NEW] Solves isochrone matrices
```

---

### 8. Best Practices

*   **Progressive Rings Sampling**: Sample points at different radii rings (inner, middle, outer). If a point in the inner ring is unreachable, outer points along that bearing can be skipped, optimizing the search grid.
*   **Coordinate projection safety**: When calculating radial coordinate offsets, adjust the longitude projection distance by dividing by $\cos(\text{latitude})$ to correct for polar convergence at higher latitudes.

---

### 9. Common Mistakes

1.  **Running individual route queries**: Fetching route paths to 50 locations using 50 separate `/route` API requests. This slows down performance and overloads the server. Use the `/table` endpoint instead.
2.  **Assuming travel reciprocity**: Assuming travel duration from point A to point B is identical to travel duration from B to A. In street networks containing one-way streets, roundabouts, and turn bans, these travel durations differ, requiring separate matrix evaluations.

---

### 10. Performance Tips

*   **Query limits**: Limit the size of table API coordinates lists to less than 200 nodes per request. This prevents CPU bottlenecks while maintaining detailed isochrone boundary resolutions.

---

### 11. Interview Questions

1.  **How does OSRM's /table API query execute faster than running multiple individual /route calls?**
    *   *Answer*: The `/route` API solves path traversals individually, performing separate Dijkstra/A* searches for each query. The `/table` API performs a single one-to-many search. It runs a single Dijkstra search outwards from the source node, traversing the routing graph tree. Once a graph node is resolved, durations to all candidate destination nodes are retrieved, avoiding redundant graph traversals.
2.  **Explain the role of the sources=0 parameter in OSRM table requests.**
    *   *Answer*: By default, `/table` computes a full $N \times N$ matrix (duration between every point in the list). Setting `sources=0` tells the solver to only calculate durations from the first coordinate in the list to all other points, resulting in a $1 \times N$ matrix. This reduces computation complexity from $O(N^2)$ to $O(N)$.

---

### 12. Principal Engineer Notes

At global shipping scale (like **DHL routing networks**), distance tables are pre-calculated for static depots.
Matrix tables are computed for millions of coordinates using highly optimized CPU architectures, which calculate transit-time cells in parallel.

---

### 13. Homework

1.  **Coordinate math**: Write a javascript helper that projects a coordinate at distance $d$ and bearing $\theta$ utilizing polar convergence adjustments.
2.  **OSRM Profiles**: Compare the isochrone shapes generated for the same starting location using `driving` profiles versus `foot` walking profiles.

---

### 14. Mini Project

Build a Node script that calls your OSRM Table endpoint and filters a list of 50 customer addresses, returning only those reachable within a 3-minute drive.
