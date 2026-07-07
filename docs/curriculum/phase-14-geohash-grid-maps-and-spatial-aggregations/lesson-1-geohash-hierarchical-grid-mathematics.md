# Phase 14: Geohash Grid Maps & Spatial Aggregations
## Lesson 14.1: Geohash Hierarchical Grid Mathematics

---

### 1. Concept

A **Geohash** is a hierarchical spatial index structure that partitions 2D geographic coordinate space into a grid of rectangular cells. Coordinates (latitude/longitude) are encoded into short base32 text strings (e.g. `u138y`). Geohashes are hierarchical: adding characters to a geohash string subdivides the grid cell, narrowing the spatial boundary box with mathematical precision.

---

### 2. Architecture

The following diagram maps the binary tree spatial grid subdivision of Geohashes:

```
    [Global Quadrant Grid: Level 1]                 [Subdivided Quadrant Grid: Level 2]
    
         +---------------+---------------+               +-------+-------+---------------+
         |               |               |               |  u11  |  u13  |               |
         |       g       |       u       |               +-------+-------+       u       |
         |               |               |               |  u10  |  u12  |               |
         +---------------+---------------+   ========>   +-------+-------+---------------+
         |               |               |               |               |               |
         |       m       |       s       |               |       m       |       s       |
         |               |               |               |               |               |
         +---------------+---------------+               +---------------+---------------+
```

---

### 3. Real World Example

In a **Surge Pricing Map** (like Uber or Lyft):
*   To calculate surge pricing areas, the backend must count passenger ride requests in real-time.
*   **Without Geohashes**: The system must run slow spatial aggregation queries over millions of coordinates.
*   **With Geohashes**: Every request coordinate is converted to a geohash string of length 6. The backend runs a fast grouping query on the geohash strings, instantly identifying surge hotspots.

---

### 4. Why It Exists

*   **Database Query Speed**: String comparisons are significantly faster than geometric spatial checks. Geohash grouping is executed using standard B-Tree indexes on text columns, avoiding spatial join overhead.
*   **Proximity caching**: Because adjacent coordinates share identical geohash prefixes, spatial queries (such as finding nearby restaurants) are solved using simple string prefix checks (e.g., querying for hashes starting with `u138`).

---

### 5. How It Works

#### Base32 Encoding Math
Geohash partitions space using a binary search tree:
1.  **Latitude Range**: $[-90^\circ, +90^\circ]$
2.  **Longitude Range**: $[-180^\circ, +180^\circ]$
3.  **Bisection Loop**:
    *   Bisect the longitude range. If the target coordinate is in the right half, assign bit `1`, else `0`.
    *   Bisect the latitude range. If the coordinate is in the top half, assign bit `1`, else `0`.
    *   Repeat this bisection, alternating between longitude and latitude, until the desired bit-depth is achieved.
4.  **Base32 Mapping**: Group the binary bits into blocks of 5 and map each block to one of the 32 characters in the Geohash alphabet (`0123456789bcdefghjkmnpqrstuvwxyz`).

---

### 6. Code Example

Here is a pure TypeScript implementation of the Geohash coordinate encoder:

```typescript
const BASE32_ALPHABET = '0123456789bcdefghjkmnpqrstuvwxyz';

export function encodeGeohash(
  lon: number,
  lat: number,
  precision: number = 6
): string {
  let lonMin = -180, lonMax = 180;
  let latMin = -90, latMax = 90;
  let geohash = '';
  let bit = 0;
  let ch = 0;
  let isEven = true;

  while (geohash.length < precision) {
    if (isEven) {
      // Bisect Longitude
      const mid = (lonMin + lonMax) / 2;
      if (lon >= mid) {
        ch = (ch << 1) | 1;
        lonMin = mid;
      } else {
        ch = (ch << 1) | 0;
        lonMax = mid;
      }
    } else {
      // Bisect Latitude
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch = (ch << 1) | 1;
        latMin = mid;
      } else {
        ch = (ch << 1) | 0;
        latMax = mid;
      }
    }

    isEven = !isEven;
    bit++;

    if (bit === 5) {
      geohash += BASE32_ALPHABET[ch];
      bit = 0;
      ch = 0;
    }
  }

  return geohash;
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
                    └── geohash/
                        └── route.ts # [NEW] Compiles density grids
```

---

### 8. Best Practices

*   **Select precision wisely**: Geohash precision levels represent different cell sizes.
    *   Precision 5: $\approx 4.9$ km $\times 4.9$ km (City macro view)
    *   Precision 6: $\approx 1.2$ km $\times 0.6$ km (Neighborhood view)
    *   Precision 7: $\approx 150$ m $\times 150$ m (Street block view)
*   **Prevent border errors**: Points located near the borders of a geohash cell will have different geohashes despite being physically close. When performing proximity searches, query the target cell's 8 adjacent neighbor cells to ensure coverage.

---

### 9. Common Mistakes

1.  **Using high precision values**: Setting precision to 10 or 12 for density grids, which creates millions of tiny cells and overloads database memory. Keep precision between 5 and 7 for visual map overlays.
2.  **Assuming cells are square**: Geohash cells are rectangular, and their aspect ratios shrink as you move away from the Equator.

---

### 10. Performance Tips

*   **Database Indexing**: Create standard B-Tree indexes on text columns containing geohash strings to optimize grouping and search queries.

---

### 11. Interview Questions

1.  **Why do geohash string lengths alternate between longitude and latitude bisections?**
    *   *Answer*: Alternating bisections ensures that the spatial grid is partitioned in both horizontal and vertical directions. Without alternation, cells would stretch into long, narrow strips, failing to represent compact bounding boxes.
2.  **How do you solve the border problem in Geohashes when searching for adjacent items?**
    *   *Answer*: The border problem occurs when two points are close but sit on opposite sides of a geohash boundary line, resulting in completely different geohash strings. To resolve this, we identify the geohash of the target coordinate and query its 8 adjacent neighbor cells (North, South, East, West, and diagonals) using prefix searches.

---

### 12. Principal Engineer Notes

At global fleet scale (like **Amazon Logistics**), geohashes are used for spatial bucketing.
Vehicles and package destinations are grouped by geohash prefixes, allowing dispatchers to allocate deliveries to drivers in localized areas using fast string matching queries.

---

### 13. Homework

1.  **Binary calculations**: Hand-calculate the first 5 bits of the geohash for coordinate `(lon: 9.52, lat: 47.16)`.
2.  **Aspect Ratio**: Calculate the width-to-height ratio of a geohash cell at the Equator versus at $60^\circ$ North latitude.

---

### 14. Mini Project

Build a Node script that encodes a list of coordinates into geohashes, groups them by hash, and logs the counts of points in each cell.
