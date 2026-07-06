# Phase 4: Importing OSM Data
## Lesson 4.1: Ingestion Tooling - osm2pgsql vs imposm3

---

### 1. Concept

To populate a local PostGIS database with OpenStreetMap data, we must import binary `.osm.pbf` dumps. This ingestion requires specialized tools because the OSM database model is **topological** (Nodes, Ways, Relations, Tags), while GIS analysis and visualization require a **geometry-expanded relational model** (tables of Points, LineStrings, and Polygons with distinct attribute columns).

The two primary open-source tools for this task are:
1.  **`osm2pgsql`**: The oldest, most widely supported importer. Written in C++, it has evolved from a rigid, static table mapper to a highly dynamic scripting engine using Lua stylesheets (the Flex output model).
2.  **`imposm3`**: A modern importer written in Go. It reads YAML mapping configurations and compiles OSM elements into custom PostgreSQL tables, optimizing speed and schema clean-up.

---

### 2. Architecture

The following diagram compares the ingestion architectures of both tools:

```
                          Raw OSM Planet Data (.osm.pbf)
                                        |
             /-------------------------------------------------\
            /                                                   \
           v                                                     v
      osm2pgsql                                               imposm3
   * Runs in C++                                           * Runs in Go
   * Custom Lua Stylesheet parser                          * Custom YAML schema parser
   * Dynamic script checks on-the-fly                      * Fast multi-threaded reading
   * Slim Mode: SQL indices for nodes                      * Slim Mode: Key-Value LevelDB indices
   * Builds custom tables in one pass                      * Builds tables in staging, swaps active schema
```

---

### 3. Real World Example

If you are building a **Transport Management System (TMS)**, you need the road network.
*   **`osm2pgsql`**: Allows you to filter out all non-road geometries (like trees or houses) using a Lua stylesheet during the import run, saving hours of write I/O and producing a slim, clean roads table.
*   **`imposm3`**: Allows defining separate staging schemas. It imports the entire region into a hidden schema, and once completed, performs an instantaneous atomic schema swap (`ALTER SCHEMA ... RENAME TO ...`), keeping the active map API online without any ingestion downtime.

---

### 4. Why It Exists

A raw planet PBF extract is highly compressed and cannot be queried directly using SQL.
Furthermore, resolving relations (multipolygons) requires reading nodes that could be located in completely different blocks of the binary file.
Importers exist to:
1.  **Maintain Temporary Node Caches**: Keep track of coordinates for all Node IDs during the import run so they can be retrieved instantly when reconstructing Way segments.
2.  **Perform Geometry Expansion**: Project node lists into LineStrings/Polygons and write them as WKB (Well-Known Binary) geometries into PostgreSQL tables.
3.  **Map Tags to Columns**: Extract unstructured key-values into structured SQL columns (e.g. converting `building=residential` to a `building` varchar column).

---

### 5. How It Works

#### osm2pgsql Ingestion Mechanics
*   **Slim Mode (`--slim`)**: By default, `osm2pgsql` requires storing the coordinate location of every node in memory to assemble ways later. For the global planet, this exceeds 128 Gigabytes of RAM. Slim mode writes these temporary node caches to PostgreSQL tables or a local flat file, enabling imports on cheap hardware with low memory.
*   **Flat Nodes (`--flat-nodes <path>`)**: For large imports, writing node coordinates to a simple binary file (an array where the offset is the Node ID and the value is the lat/lon pair) bypasses SQL database lookup overhead. This speeds up imports of large regions (like Europe or the full Planet) by over 10x.

#### imposm3 Ingestion Mechanics
*   **LevelDB Cache**: `imposm3` uses a local embedded LevelDB key-value database to cache node coordinates, which is faster than writing node caches to PostgreSQL tables.
*   **Generalized Tables**: It supports creating generalized tables automatically (e.g., creating simplified roads for zoom levels 5-10 and detailed roads for zoom level 15+).

---

### 6. Code Example

Here is the CLI parameter comparison for executing production imports:

```bash
# 1. Production osm2pgsql execution
# --create: Clear existing tables and write fresh data
# --slim: Use database tables to store temporary node references (saves RAM)
# --cache 4000: Allocate 4GB of RAM for caching coordinates
# --flat-nodes /data/flat-nodes.bin: Use flat binary file cache (essential for large regions)
# --output flex: Use the new Lua Flex output model
# --style /data/osm-style.lua: Point to our mapping stylesheet
osm2pgsql \
  --create \
  --slim \
  --cache 4000 \
  --flat-nodes /data/flat-nodes.bin \
  --database="postgresql://postgres:postgres_password@127.0.0.1:5432/osm_gis" \
  --output=flex \
  --style=/data/osm-style.lua \
  /data/liechtenstein-latest.osm.pbf

# 2. Production imposm3 execution
# -mapping: YAML configuration defining tables
# -write: Parse PBF and populate staging tables
# -deployproduction: Swap staging tables with production schema
imposm import \
  -connection="postgis://postgres:postgres_password@127.0.0.1:5432/osm_gis" \
  -mapping=/data/mapping.yaml \
  -read /data/liechtenstein-latest.osm.pbf \
  -write \
  -deployproduction
```

---

### 7. Folder Structure

Ingestion tooling, docker files, and shell execution drivers are organized under the database workspace:

```
packages/
└── database/
    ├── import-osm.sh         # Bash runner script
    ├── docker-compose.yml    # Database setup
    └── src/
        └── osm-style.lua     # Lua flex style script
```

---

### 8. Best Practices

*   **Use Flat Nodes for Large Datasets**: Always use `--flat-nodes` when importing datasets larger than a single country. This reduces disk write exhaustion and cuts import time dramatically.
*   **Memory Allocations**: Set `--cache` to at least 75% of your available system memory when not using flat-nodes, but leave enough room for PostgreSQL's `shared_buffers` and operating system processes.
*   **Use the Flex Model**: Avoid the old classic C-style style configs. Modern GIS schemas must use the flexible Lua output model for tag sanitization and schema isolation.

---

### 9. Common Mistakes

1.  **Running out of Disk Space in Slim Mode**: In slim mode, PostgreSQL indexes node tables dynamically. For the global planet, these node reference tables grow to over 600GB! If you run out of disk space, the import crashes. Use `--flat-nodes` to write coordinates to a single 60GB flat binary file instead.
2.  **Using `--drop` on Live Sync Systems**: The `--drop` flag deletes the temporary slim tables once the import finishes, saving disk space. However, if you drop these tables, you **cannot apply incremental updates** later because the database no longer has node coordinate references to resolve incoming changes.

---

### 10. Performance Tips

*   **Postgres Configuration Tuning**: During an import run, PostgreSQL is hit with millions of raw inserts. To prevent performance bottlenecks, adjust these settings in `postgresql.conf` before running imports:
    *   `fsync = off` (Disable disk sync during import, then re-enable after completion).
    *   `synchronous_commit = off`
    *   `checkpoint_timeout = 1h`
    *   `max_wal_size = 10GB`

---

### 11. Interview Questions

1.  **What is the purpose of the --flat-nodes parameter in osm2pgsql?**
    *   *Answer*: It writes the latitude and longitude coordinates of all parsed Nodes to a flat binary file on disk (using a simple offset index) instead of inserting them into temporary PostgreSQL tables. This bypasses database lock and indexing overhead, reducing RAM requirements and speeding up ingestion by over 10x for continental datasets.
2.  **Why can't you apply replication diff updates if you run osm2pgsql with the --drop flag?**
    *   *Answer*: The `--drop` flag deletes the temporary "slim mode" coordinate tracking tables (like `planet_osm_nodes` and `planet_osm_ways`) after the initial import is complete to save disk space. However, when applying incremental updates (`.osc` change files), the database needs these node reference coordinates to reconstruct modified ways and relations. Without them, sync updates fail.

---

### 12. Principal Engineer Notes

#### Choice of tooling at enterprise scale:
*   **OpenStreetMap Foundation** uses `osm2pgsql` because it is the reference tool for standard rendering schemas.
*   **Mapbox** and **Teralytics** write custom Go/C++ parsing pipelines that parse PBF blocks in parallel, streaming coordinates directly into memory-mapped key-value databases (LMDB) or custom binary tiles formats rather than SQL databases, keeping ingestion latency low.

---

### 13. Homework

1.  **Command Validation**: Write a bash script that validates if `osm2pgsql` is installed in your local system or Docker daemon.
2.  **Performance Calculation**: Calculate the difference in disk space required for slim mode PostgreSQL tables versus a flat-nodes binary file for 3 billion nodes.

---

### 14. Mini Project

Write a Node script that monitors disk I/O and RAM usage during an `osm2pgsql` import run and outputs a CSV report of system metrics.
