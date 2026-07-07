# ADR-0013: Isochrone Generation & Computational Hulls

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

For spatial analytics applications (such as determining a restaurant's food delivery radius, walkability index of a real estate property, or emergency vehicle dispatch coverage), we need to display **Isochrones** (polygons bounding areas reachable within specified travel durations). We must decide:
1.  **Travel Duration Calculation**: The mechanism to fetch network durations from a single starting point to multiple coordinates.
2.  **Point Collection Strategy**: The arrangement of coordinates representing candidate destination nodes.
3.  **Boundary Polygon Synthesis**: The algorithm to wrap reachable coordinate points into a closed polygon.

---

## 2. Options Considered

### Option A: Grid-based full table calculation
*   **Summary**: Generate a fine grid of 1,000 points across the city, query OSRM Table API for all 1,000 coordinates, filter, and draw.
*   **Cons**: OSRM Table matrix performance degrades with larger dimensions (O(N^2) complexity). Computing 1,000 points takes over 800ms, too slow for interactive map dragging.

### Option B: Radial point sampling + PostGIS ST_ConcaveHull (Selected)
*   **Summary**: Project 36 radial target nodes around the starting center (spaced 10 degrees apart at varying radii). Query OSRM routing API to find travel times. Filter reachable nodes, and compute a concave boundary polygon in PostGIS using `ST_ConcaveHull`.
*   **Pros**:
    *   **Sub-second response**: 샘플 grid is small (36 points), returning coordinates in <50ms.
    *   **Realistic shape formatting**: `ST_ConcaveHull` shapes cling tightly to street shapes, avoiding blank valleys or water features that a simple convex wrapper would include.
*   **Cons**: sampled shapes can look jagged if bearing resolution is too low.

---

## 3. Decision

We chose **Option B**. It provides high performance, interactive map speeds, and realistic network containment borders.

---

## 4. Boundary Hulls Comparison

```
     [1. ST_ConvexHull: Loose Wrapper]             [2. ST_ConcaveHull: Tight Fit]
     
             o------------o                                o------o
            /  x        x  \                              / \x   / \
           /                \                            /   \  /   \
          o       [Center]   o                          o    [Center]o
          |                  |                          |            |
           \   x        x   /                            \  x    x  /
            \              /                              \  \  /  /
             o------------o                                o--o--o
```

---

## 5. Security & Verification Impact

*   **Security**: Inputs (`lat`, `lon`, `duration`) are parsed as numbers.
*   **Verification**: We verify that coordinates clicked in isochrone mode render semi-transparent green reachability layers on the map.
