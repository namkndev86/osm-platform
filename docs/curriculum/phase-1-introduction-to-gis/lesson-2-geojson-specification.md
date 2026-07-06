# Phase 1: Introduction to GIS
## Lesson 1.2: GeoJSON Specifications & Geometry Standards

---

### 1. Concept

**GeoJSON** is a format for encoding a variety of geographic data structures using JavaScript Object Notation (JSON). The specification is governed by **RFC 7946** (published in August 2016, superseding the original 2008 GeoJSON specification).

A GeoJSON object can represent:
1.  **Geometry**: A region of space (Point, LineString, Polygon, etc.).
2.  **Feature**: A spatially bounded entity containing a geometry and custom semantic properties (metadata).
3.  **FeatureCollection**: A list of Features.

---

### 2. Architecture

The structural composition of GeoJSON objects is highly hierarchical:

```
+--------------------------------------------------------------+
|                     FeatureCollection                        |
|   type: "FeatureCollection"                                  |
|   features: [ Feature, Feature, ... ]                        |
+--------------------------------------------------------------+
                               |
                               v
+--------------------------------------------------------------+
|                          Feature                             |
|   type: "Feature"                                            |
|   id: string | number                                        |
|   properties: { name: "City Center", population: 5000 }      |
|   geometry: Geometry | null                                  |
+--------------------------------------------------------------+
                               |
                               v
+--------------------------------------------------------------+
|                          Geometry                            |
|   type: "Point" | "LineString" | "Polygon" | etc.            |
|   coordinates: Array of numbers/arrays                       |
+--------------------------------------------------------------+
```

---

### 3. Real World Example

When drawing delivery geofences on a map dashboard in a Logistics control tower:
1.  The dispatcher draws a polygon boundary.
2.  The React frontend captures the coordinates as a GeoJSON Feature and sends it to the NestJS backend:
    ```json
    {
      "type": "Feature",
      "properties": {
        "zone_id": "zone-781",
        "name": "Downtown Delivery Hub"
      },
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [[106.6, 10.7], [106.7, 10.7], [106.7, 10.8], [106.6, 10.8], [106.6, 10.7]]
        ]
      }
    }
    ```
3.  The NestJS backend validates the winding order and geometry, then stores it in PostGIS.

---

### 4. Why It Exists

Before GeoJSON, web developers had to parse verbose XML schemas like KML (Keyhole Markup Language) or GPX.
*   **GeoJSON** is lightweight, maps 1-to-1 to JavaScript objects, and is natively supported by modern rendering engines like MapLibre GL JS, Mapbox, and Leaflet.
*   By specifying coordinate rules (always `[longitude, latitude]` and EPSG:4326), it eliminates CRS confusion across client-server communications.

---

### 5. How It Works

#### Geometries
1.  **Point**: `[lng, lat]` (e.g. `[102.0, 0.5]`)
2.  **MultiPoint**: Array of Points (e.g. `[[102.0, 0.5], [103.0, 1.0]]`)
3.  **LineString**: Array of 2 or more coordinates (e.g. `[[102.0, 0.0], [103.0, 1.0]]`)
4.  **MultiLineString**: Array of LineStrings.
5.  **Polygon**: Array of linear rings coordinates.
    *   The first ring is the **exterior ring** (outer boundary).
    *   Any subsequent rings are **interior rings** (holes/exceptions).
6.  **MultiPolygon**: Array of Polygons.
7.  **GeometryCollection**: Array of different geometry objects.

#### The Right-Hand Rule (Winding Order)
Under RFC 7946:
*   Exterior rings MUST follow the **Counter-Clockwise (CCW)** winding order.
*   Interior rings (holes) MUST follow the **Clockwise (CW)** winding order.

This rule is vital. When mapping polygons onto a sphere, if you do not specify winding order, a polygon could represent either the small area inside the boundaries or the entire rest of the globe outside the boundaries. By looking down at the surface, a counter-clockwise path defines the area to its left (the inside).

$$\text{Signed Area} = \frac{1}{2} \sum_{i=0}^{n-1} (x_{i+1} - x_i)(y_{i+1} + y_i)$$

*   If the sum is negative, it winds **Counter-Clockwise (CCW)**.
*   If positive, it winds **Clockwise (CW)**.

---

### 6. Code Example

See the production implementation of the winding order math in our [`geojson.ts`](file:///home/namnk/ws/github/osm-platform/packages/core-gis-math/src/geojson.ts) module.

```typescript
export function calculateWindingOrder(ring: [number, number][]): "CCW" | "CW" | "Colinear" {
  let sum = 0.0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const p1 = ring[i];
    const p2 = ring[(i + 1) % n];
    sum += (p2[0] - p1[0]) * (p2[1] + p1[1]);
  }
  if (Math.abs(sum) < 1e-15) return "Colinear";
  return sum < 0.0 ? "CCW" : "CW";
}
```

---

### 7. Folder Structure

```
packages/
└── core-gis-math/
    ├── src/
    │   ├── geojson.ts      # Schema validator and winding checks
    │   └── index.ts
    └── tests/
        └── geojson.test.ts # Validation & BBOX test suite
```

---

### 8. Best Practices

*   **Closure**: Ensure all LinearRings contain at least 4 coordinate coordinates, and the first point matches the last point exactly.
*   **Coordinate Clamping**: Clamping longitude to $[-180.0, 180.0]$ and latitude to $[-90.0, 90.0]$ prevents projection exceptions downstream.
*   **BBOX Cache**: If you have huge polygons, compute their BBOX once and store it on the JSON object's `"bbox"` field. This speeds up viewport bounding checks on the client.

---

### 9. Common Mistakes

1.  **Winding Order Distortions**: Creating exterior rings clockwise. Some servers or renderers (e.g. MongoDB geospatial query engine) will throw parsing exceptions or invert the search, capturing the whole world *except* your polygon.
2.  **Coordinates Array Nesting**:
    *   Point coordinates: `[lng, lat]` (single depth).
    *   Polygon coordinates: `[[[lng, lat], ...]]` (triple depth - an array containing a list of rings, where each ring is a list of points).
    *   *Common bug*: Omitting the outer array for polygons with no holes.

---

### 10. Performance Tips

*   **Size Optimization**: GeoJSON is verbose. If you are transmitting large shapes over WebSocket or REST APIs, consider using:
    *   **TopoJSON**: Encodes topology rather than individual shapes, merging shared borders to compress files by up to 80%.
    *   **Geobuf**: Binary encoding of GeoJSON using Protocol Buffers (protobuf), reducing parse and payload size dramatically.

---

### 11. Interview Questions

1.  **What is the difference between the 2008 GeoJSON specification and RFC 7946 regarding projections?**
    *   *Answer*: The 2008 specification allowed specifying alternate coordinate reference systems (CRS) using a `"crs"` field. RFC 7946 deprecated this field, declaring that all coordinates must be in geographic longitude/latitude using WGS 84 datum (EPSG:4326).
2.  **Why does a Polygon require an array of coordinate arrays, rather than a single coordinate array?**
    *   *Answer*: Because a Polygon can contain holes. The first array represents the outer perimeter (exterior boundary). Any subsequent arrays represent interior rings (holes) that are subtracted from the main polygon.

---

### 12. Principal Engineer Notes

At scale, sending raw GeoJSON from NestJS to a React client is a bottleneck. For static map details (like city administrative borders), we convert GeoJSON into **Mapbox Vector Tiles (MVT)** or **PMTiles**. MVTs encode geometries as simple integer drawing commands (e.g. `moveTo`, `lineTo`), reducing size and allowing the client's GPU to render shapes directly.

---

### 13. Homework

1.  **GeoJSON Parsing**: Write a script that checks a coordinates ring and, if it is CW, reverses it to CCW so it complies with the Right-Hand Rule.
2.  **BBOX calculation**: Prove mathematically how a bounding box check `[minLon, minLat, maxLon, maxLat]` can be used as a fast bounding filter before running heavy point-in-polygon raycasting.

---

### 14. Mini Project

Create a Node script that parses a GeoJSON file, checks if all Polygons conform to the Right-Hand Rule, and if not, fixes the winding order and saves the corrected output to a new file.
