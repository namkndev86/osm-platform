# Phase 2: Understanding OpenStreetMap
## Lesson 2.1: OSM Data Primitives & Topological Model

---

### 1. Concept

OpenStreetMap (OSM) uses a unique **topological data model** instead of storing simple geographic shapes directly. In standard GIS (like Esri Shapefiles or GeoJSON), every feature is self-contained with its own coordinate geometries. In OSM, features are built by referencing shared topological nodes.

This model is composed of three core **primitives**:
1.  **Node (`node`)**: A single point on the Earth's surface defined by latitude and longitude. Nodes represent point features (like shops) or form the vertices of lines and boundaries.
2.  **Way (`way`)**: An ordered list of between 2 and 2,000 nodes. A way can represent a line (like a street) or, if the first node ID matches the last node ID, a closed loop (like a building outline or lake).
3.  **Relation (`relation`)**: A collection of nodes, ways, and/or other relations. Relations represent complex geographic associations (like administrative boundaries, bus routes, or multipolygons with islands and holes).

Every primitive has:
*   A globally unique **ID** (64-bit integer).
*   A set of **Tags**: Key-value metadata describing the feature.

---

### 2. Architecture

The following diagram shows the logical relationships between the OSM primitives and how they form complex shapes:

```
                  +-----------------------+
                  |       Relation        |
                  |  e.g., Multipolygon   |
                  +-----------------------+
                     /                 \
        [role: outer]                   [role: inner]
                   /                     \
      +-----------------+           +-----------------+
      |       Way       |           |       Way       |
      |  (Exterior Ring)|           |  (Interior Ring)|
      +-----------------+           +-----------------+
         /     |     \                 /     |     \
        /      |      \               /      |      \
     Node     Node    Node         Node     Node    Node
   (Lat,Lon)(Lat,Lon)(Lat,Lon)   (Lat,Lon)(Lat,Lon)(Lat,Lon)
```

---

### 3. Real World Example

Let's inspect a building with an open inner courtyard:
1.  **Exterior Ring**: Defined by a closed `way` (ID: `201`), referencing nodes `11`, `12`, `13`, `14`, `11`.
2.  **Interior Courtyard**: Defined by a closed `way` (ID: `202`), referencing nodes `21`, `22`, `23`, `24`, `21`.
3.  **Multipolygon Relation**: Defined by a `relation` (ID: `501`) containing:
    *   Member Way `201` with role `"outer"`.
    *   Member Way `202` with role `"inner"`.
    *   Tags: `{ "type": "multipolygon", "building": "apartments" }`.

---

### 4. Why It Exists

The topological model was chosen for OSM for several reasons:
*   **Preventing Redundancy**: If two administrative borders run along the center of a river, a standard GIS repeats the river coordinates for both polygon borders. In OSM, both borders (relations) reference the same Way representing the river. If the river coordinates change, they are updated in one place.
*   **Data Integrity**: Sharing nodes prevents gaps or overlaps between adjacent shapes (e.g., ensuring a forest polygon aligns perfectly with an adjacent field boundary).
*   **Efficiency**: Saves substantial disk space by storing coordinates only once in Nodes.

---

### 5. How It Works

#### Primitive Structures

```json
{
  "type": "node",
  "id": "1826354",
  "lat": 10.762622,
  "lon": 106.660172,
  "tags": { "amenity": "cafe", "name": "Antigravity Coffee" }
}
```

*   **Nodes**: Contain coordinates.
*   **Ways**: List of Node IDs. They do *not* contain coordinates. To construct the line, the consumer must look up the coordinates of each Node ID.
*   **Relations**: List of Member objects, each containing:
    *   `type`: "node" | "way" | "relation"
    *   `ref`: ID of the target element.
    *   `role`: String describing the element's purpose (e.g., `"outer"`, `"inner"`, `"north"`, `"stop"`).

---

### 6. Code Example

The code for segment stitching and multipolygon assembly is implemented in our [`assembler.ts`](file:///home/namnk/ws/github/osm-platform/packages/osm-parser/src/assembler.ts) module.

Here is the fundamental logic for assembling a closed Way into a GeoJSON Polygon:

```typescript
import { OSMData, Position } from "./types.js";
import { calculateWindingOrder } from "@osm-platform/core-gis-math";

export function assemblePolygon(wayId: string, osmData: OSMData) {
  const way = osmData.ways.get(wayId);
  if (!way) throw new Error("Way not found");

  const ring: Position[] = way.nodeRefs.map(ref => {
    const node = osmData.nodes.get(ref);
    if (!node) throw new Error(`Missing node ${ref}`);
    return [node.lon, node.lat];
  });

  // Ensure RFC 7946 compliance (exterior CCW)
  if (calculateWindingOrder(ring) === "CW") {
    ring.reverse();
  }

  return {
    type: "Feature",
    id: `way/${way.id}`,
    properties: { ...way.tags },
    geometry: { type: "Polygon", coordinates: [ring] }
  };
}
```

---

### 7. Folder Structure

```
packages/
└── osm-parser/
    ├── src/
    │   ├── types.ts        # Node, Way, Relation models
    │   ├── parser.ts       # XML processing
    │   ├── assembler.ts    # Stitching & GeoJSON generation
    │   └── index.ts
    └── tests/
        └── parser.test.ts  # Verification suite
```

---

### 8. Best Practices

*   **Incomplete Geometries**: Always handle missing elements defensively. When reading a subset of OSM data, a Way may reference Node IDs that are outside the downloaded bounding box. Your code must handle missing references gracefully without crashing.
*   **Role Normalization**: Do not assume all outer ways have the role `"outer"`. If a relation has a single way member, the role field is often left blank (`""`). Treat blank roles as `"outer"` by default.
*   **Tag Inheritance**: In multipolygons, tags descriptive of the geometry (like `building=yes` or `natural=water`) must be read from the **Relation**, not the member Ways. Member ways of a multipolygon should generally only have boundary tags or no tags at all.

---

### 9. Common Mistakes

1.  **Ignoring Winding Order**: Writing coordinate rings in the wrong direction, which breaks GIS database index searches.
2.  **Assuming Sorted Member Ways**: Assuming that the ways inside a relation are ordered sequentially. In reality, contributors edit and add ways in random order. Your parser must explicitly match start/end node endpoints to stitch segments together.
3.  **Self-Intersecting Loops**: Ways that cross themselves. These are invalid geometries in OGC standards and must be split or flagged during ingestion.

---

### 10. Performance Tips

*   **In-Memory Indirection**: When processing, lookup operations on Maps (`Map<string, Node>`) are $O(1)$. However, resolving a relation referencing thousands of ways containing tens of thousands of nodes consumes substantial CPU cycles. For high-speed parsing, index node coordinates as flat float arrays (`Float64Array`) keyed by sequential internal integers rather than string IDs to minimize memory references.

---

### 11. Interview Questions

1.  **What is the difference between an 'open way' and a 'closed way' in OSM?**
    *   *Answer*: An open way represents linear features like streets, rivers, or railways, where the first node ID does not match the last node ID. A closed way represents polygons or closed loops (like buildings or boundaries) where the first and last node IDs match.
2.  **How are holes represented in OSM polygons?**
    *   *Answer*: A single closed way cannot represent a polygon with a hole. Holes require creating a `relation` of type `multipolygon`. The outer boundary is added as a member way with the role `"outer"`, and the hole boundary is added as a member way with the role `"inner"`.

---

### 12. Principal Engineer Notes

#### Design choices in OSM vs Commercial providers:
*   **OSM** maintains a single topological database. While great for editing, it makes rendering map tiles directly from the source extremely slow because every geometry must be resolved.
*   **Commercial mapping engines (Google, Mapbox)** perform "geometry expansion" at ingestion. They convert the topological nodes/ways into fully calculated geometries (like WKB/WKT Polygons) and write them into databases (like PostGIS). The topological relations are discarded during rendering to maximize throughput.

---

### 13. Homework

1.  **Code Challenge**: Implement a function that takes a stitched closed ring and checks if it self-intersects.
2.  **Topological trace**: Given a list of way segments:
    *   Way A: `[1, 2, 3]`
    *   Way B: `[5, 4, 3]`
    *   Way C: `[1, 6, 5]`
    Show how you would merge these step-by-step to form a closed ring `[1, 2, 3, 4, 5, 6, 1]`.

---

### 14. Mini Project

Write a CLI program that parses a sample OSM XML file and outputs the count of all elements grouped by their `highway` or `building` tag value.
