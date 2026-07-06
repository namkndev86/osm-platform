# ADR-0003: OSM Topological Parser & Geometry Assembly Design

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

OpenStreetMap (OSM) does not store geometry data directly for complex elements. It utilizes a topological data model composed of three primitives:
1.  **Nodes**: Points in space containing lat/lon coordinates.
2.  **Ways**: Ordered lists of node references (defining polylines or polygon boundaries).
3.  **Relations**: Ordered lists of members (nodes, ways, or other relations) representing complex structures (like administrative boundaries, turn restrictions, or multipolygons).

To display or analyze this data, we must resolve this topological graph. Points are simply nodes. Lines are ways. Polygons are closed ways.
However, **Multipolygons** are relations where outer and inner boundaries are often split into multiple, disconnected open way segments. To build a valid GeoJSON Polygon or MultiPolygon, we need an assembly engine that programmatically:
*   Stitches discontinuous open way segments sharing endpoints into closed rings.
*   Distinguishes outer boundaries from inner holes.
*   Enforces correct winding order (CCW outer, CW inner) matching RFC 7946.

---

## 2. Options Considered

### Option A: Read Geometries Directly Using Third-Party OSMIUM / GDAL Wrappers
*   **Summary**: Use native C++ bindings to read OSM files and emit finished GeoJSON shapes.
*   **Pros**: Highly optimized, handles massive planet-scale files natively.
*   **Cons**: Conceals the underlying mathematical and topological assembly rules. Requires compiling native binary extensions (like `libosmium` or `gdal`) on the host system, which introduces deployment friction.

### Option B: Custom Pure TypeScript Topological Assembly Engine
*   **Summary**: Implement custom XML parsing and topological graph stitching inside `packages/osm-parser` using pure TypeScript.
*   **Pros**:
    *   No native binary requirements; runs everywhere.
    *   Provides deep, transparent insight into how topological elements are parsed and stitched.
    *   Integrates natively with the `@osm-platform/core-gis-math` package.
*   **Cons**: Memory-bound. Not suitable for parsing the entire 70GB Planet PBF file directly in-memory, but perfect for processing local bounds, updates, and learning.

---

## 3. Decision

We selected **Option B (Custom Pure TypeScript Topological Assembly Engine)**. To keep parsing clean, we will use `fast-xml-parser` to transform the XML schema into a structured JS object, and then write the custom assembly math ourselves.

Scope of implementation:
1.  Define TypeScript interface types representing Nodes, Ways, Relations, and Tags.
2.  Parse OSM XML elements and store them in memory indices (Maps) by their IDs.
3.  Implement a stitching algorithm: starting with a way segment, traverse endpoints of other segments to form closed loops.
4.  Assert CCW winding for outer rings and CW winding for inner rings using `@osm-platform/core-gis-math`.

---

## 4. Segment Stitching Algorithm Design

For a list of member ways in a relation:
1.  Extract all node IDs for each way segment.
2.  Find connected components:
    *   Initialize an empty list of closed rings.
    *   Maintain a list of active open coordinates paths.
    *   For each way segment, attempt to prepend or append it to an existing active path if their endpoints match:
        *   `path.end === segment.start` $\implies$ Append segment.
        *   `path.end === segment.end` $\implies$ Append reversed segment.
        *   `path.start === segment.start` $\implies$ Prepend reversed segment.
        *   `path.start === segment.end` $\implies$ Prepend segment.
    *   If no matching path exists, start a new active path.
    *   If a path's start node matches its end node, move it to the list of closed rings.
3.  Verify winding order of all closed rings:
    *   Compute the signed area using the Shoelace formula.
    *   Ensure the exterior ring is Counter-Clockwise (CCW).
    *   Ensure all holes/interior rings are Clockwise (CW).
    *   If any ring violates these rules, reverse its coordinates sequence.

---

## 5. Security & Verification Impact

*   **Security**: Inputs must be checked for circular relation loops to prevent Infinite Loop Denial of Service (DoS) attacks on the parser thread.
*   **Verification**: Unit tests will verify segment stiching with:
    *   A single closed way (simple polygon).
    *   Two open way segments that must be stitched end-to-end to form a closed polygon.
    *   A polygon with an inner hole represented by a separate way.
