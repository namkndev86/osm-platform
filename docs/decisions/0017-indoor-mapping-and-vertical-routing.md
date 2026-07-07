# ADR-0017: Indoor Mapping & Vertical Routing

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

For shopping malls, airports, and multi-story warehouses, mapping flat 2D shapes is insufficient. We must manage multi-level layouts, floor selectors, and vertical navigation (stairs/escalators/elevators). We need to decide:
1.  **Indoor POI Schema**: How to model floor relationships in spatial databases.
2.  **Floor Filter Interface**: How the UI filters map displays based on vertical coordinates.

---

## 2. Decision

We chose to extend `osm_pois` with a integer `floor` attribute (defaulting to 0 for ground level). The frontend client queries the API and filters rendering layers dynamically on the GPU based on the active selected floor index.

---

## 3. Benefits

*   **Fast floor transitions**: Rendering layers filter elements instantly.
*   **Lean architecture**: Avoids deploying heavy separate indoor engines, keeping PostGIS tables unified.
