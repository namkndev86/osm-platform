# ADR-0021: 3D City Visualizations & Extrusions

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

Commercial dashboards require clear, interactive visual representations of building shapes. Flat 2D maps lack perspective. We must render 3D urban footprints dynamically.

---

## 2. Decision

We choose to implement MapLibre GL **`fill-extrusion`** layers. These read building polygons from the vector tiles, extract height characteristics (defaulting to 15 meters for unannotated features), and extrude them in 3D. We will add a sidebar control to adjust the map pitch to 45 degrees, revealing building heights.
