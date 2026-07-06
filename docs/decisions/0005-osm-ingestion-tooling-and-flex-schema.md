# ADR-0005: OSM Ingestion Tooling & Flex Schema Configuration

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To populate our PostGIS database with OpenStreetMap data, we need a reliable ingestion utility. The raw data is distributed as weekly binary `.osm.pbf` files. We must select:
1.  **Ingestion Utility**: Evaluate `osm2pgsql` versus `imposm3`.
2.  **Output Mapping Model**: How nodes, ways, and relations are structured into SQL tables (Classic style versus modern Flex style).

---

## 2. Options Considered

### Option A: `imposm3` (Go-based Importer)
*   **Summary**: Custom compiled importer written in Go that translates PBF elements into relational databases using JSON configurations.
*   **Pros**: Highly optimized; compiles and runs fast. Automatically handles mapping relations without bloating memory.
*   **Cons**: Lacks active maintenance. Less support for advanced spatial operations during ingestion compared to `osm2pgsql`'s modern updates.

### Option B: `osm2pgsql` Classic Output Mode
*   **Summary**: Importer that reads a static `.style` text configuration file and writes geometries to standard hardcoded tables (`planet_osm_point`, `planet_osm_line`, `planet_osm_polygon`, `planet_osm_roads`).
*   **Pros**: The industry standard for over a decade; used by traditional OpenStreetMap Carto rendering styles.
*   **Cons**: Rigid. All tags are shoved into a single `tags` hstore/jsonb column or pre-defined flat columns. You cannot customize table structures, change column names, or split attributes cleanly without writing heavy post-processing SQL queries.

### Option C: `osm2pgsql` Modern Flex Output Mode (Selected)
*   **Summary**: Modern output engine driven by **Lua stylesheets**.
*   **Pros**:
    *   **Fully Customizable**: We define exact SQL tables, custom columns, and data types (integer, varchar, JSONB) directly inside the Lua script.
    *   **Dynamic Filtering**: We can drop unused tags before writing to disk, reducing database storage size by over 50%.
    *   **Advanced geometry handling**: We can transform multi-vertex ways, calculate polygon centroids during ingestion, and merge lines dynamically.
*   **Cons**: Requires familiarity with Lua scripting logic.

---

## 3. Decision

We chose **Option C (`osm2pgsql` with the Flex output model)**. It matches our enterprise criteria for modular, clean database schemas, enabling us to avoid bloating PostGIS with thousands of unused tags while providing high-performance query lanes.

We will define three cleanly indexed tables:
1.  `osm_pois` (Point geometries) containing POI amenities, shops, and names.
2.  `osm_roads` (LineString geometries) containing road networks, class designations, and speeds.
3.  `osm_buildings` (Polygon geometries) containing structured footprints.

---

## 4. Ingestion Infrastructure Topology

Ingestion is executed containerized:
*   An official `osm2pgsql/osm2pgsql:1.11.0` Docker image is pulled.
*   It mounts the local directory containing our custom `osm-style.lua` script and the downloaded `.osm.pbf` file.
*   It connects directly to the PostGIS instance (mapped to port `5435` on the host, resolved via the host bridge connection inside the Docker runner).

---

## 5. Security & Verification Impact

*   **Security**: The database password is read from container environment arguments. Ingestion uses a distinct schema to prevent modifying other operational database tables.
*   **Verification**: The automated test script runs counts on our custom `osm_*` tables after ingestion completes, verifying that rows are correctly populated with geometry details.
