# Phase 4: Importing OSM Data
## Lesson 4.3: Incremental Updates & Ingestion Performance Tuning

---

### 1. Concept

Running a production GIS platform requires maintaining a **live dataset**. Importing the global map from scratch can take over 24 hours of computing time. To update roads and POIs without rebuilding the database, we must set up **Incremental Updates** (applying minutely/hourly changesets).
Furthermore, parsing and writing billions of spatial records is highly resource-intensive. Optimizing this process requires tuning both the **importer parameters** (like `osm2pgsql` memory caches) and the **PostgreSQL server configuration** (like WAL buffers, write configurations, and transaction timeouts).

---

### 2. Architecture

The following diagram maps the incremental sync data flow from the global mirror down to our local database:

```
+---------------------------------------------------------------+
|                Geofabrik / OSM Update Mirror                  |
+---------------------------------------------------------------+
                               |
                               |  [1. Pull sequence index diff: .osc.gz]
                               v
+---------------------------------------------------------------+
|                     Local Ingestion Server                    |
+---------------------------------------------------------------+
        |                                             |
        |  [2. Merge & Process Diff]                  |  [3. Query current state]
        v                                             v
+-----------------------+                     +-----------------------+
|  osm2pgsql -a (append)|                     |  state.txt (State Log)|
+-----------------------+                     +-----------------------+
        |                                             |
        \                                            /
         \                                          /
          v                                        v
+---------------------------------------------------------------+
|                    Local Spatial Database (PostGIS)           |
+---------------------------------------------------------------+
```

---

### 3. Real World Example

Consider a **Ride Hailing** platform (like Uber or Grab) operating in a fast-developing city:
1.  A new highway segment or bridge is opened to traffic, and local map editors immediately add it to OpenStreetMap.
2.  The company's backend runs an automated scheduler every 15 minutes.
3.  The scheduler downloads the latest 15 minutely diffs, runs `osm2pgsql --append` using our Lua stylesheet, updates the routing engine's memory graphs, and allows drivers to immediately map routes through the new highway.

---

### 4. Why It Exists

*   **Ingestion Bottlenecks**: The global planet dataset contains over 8 billion nodes. Reading, parsing, indexing, and writing this dataset from scratch can consume Terabytes of SSD write cycles, exhausting system resources.
*   **Real-time requirements**: Last-mile delivery and routing systems cannot operate on stale maps. Business efficiency depends on picking up new streets, address pins, and turn restrictions immediately.

---

### 5. How It Works

#### osm2pgsql Append Mode (`--append`)
To execute incremental updates, `osm2pgsql` is run with the `-a` or `--append` flag:
1.  It reads the `.osc` (OSM Change) file containing create, modify, and delete blocks.
2.  It queries the local "slim tables" (node/way caches) to find matching coordinates.
3.  It updates or deletes corresponding records in our production tables (`osm_pois`, `osm_roads`, `osm_buildings`) within a single database transaction.

#### Performance Tuning Parameters

1.  **Cache Size (`-C` or `--cache`)**: Allocates RAM for storing node coordinates during ingestion.
    *   *Formula*: For a region of size $N$ gigabytes, allocate $C \approx 1.5 \times N$ megabytes of cache.
2.  **Shared Buffers (`shared_buffers`)**: Controls the amount of memory PostgreSQL uses for shared memory buffers. Set to 25% of total system RAM during ingestion.
3.  **Work Mem (`work_mem`) / Maintenance Work Mem (`maintenance_work_mem`)**: Controls sorting memory and index rebuild memory. Set `maintenance_work_mem` to 10% of system RAM during imports to speed up GiST index construction.

---

### 6. Code Example

Here is the bash sequence demonstrating how to configure PostgreSQL settings for fast imports, run an append update, and re-apply indexing checks:

```bash
# 1. Optimize PostgreSQL parameters for bulk write
# Connect to PostgreSQL and adjust runtime configuration
psql -U postgres -d osm_gis_test -c "
  ALTER SYSTEM SET fsync = 'off';
  ALTER SYSTEM SET synchronous_commit = 'off';
  ALTER SYSTEM SET checkpoint_timeout = '1h';
  ALTER SYSTEM SET max_wal_size = '20GB';
  SELECT pg_reload_conf();
"

# 2. Execute incremental append update
# -a / --append: Mode for applying updates
# --slim: Keep coordinates cache tables active for resolution
osm2pgsql \
  --append \
  --slim \
  --cache 2048 \
  --database="postgresql://postgres:postgres_password@127.0.0.1:5435/osm_gis_test" \
  --output=flex \
  --style=/data/src/osm-style.lua \
  /data/updates.osc.gz

# 3. Restore PostgreSQL safe production parameters after import completes
psql -U postgres -d osm_gis_test -c "
  ALTER SYSTEM RESET fsync;
  ALTER SYSTEM RESET synchronous_commit;
  ALTER SYSTEM RESET checkpoint_timeout;
  ALTER SYSTEM RESET max_wal_size;
  SELECT pg_reload_conf();
"
```

---

### 7. Folder Structure

We run replication agents and scheduling scripts under our deployment structures:

```
packages/
└── database/
    ├── import-osm.sh         # Launch scripts
    └── src/
        └── osm-style.lua     # Flexible stylesheet mapping
```

---

### 8. Best Practices

*   **Fsync warning**: Turning `fsync = off` speeds up imports by 3-5x because PostgreSQL doesn't force blocks to disk immediately. However, if your server crashes or loses power during the import, the database **will be corrupted**. Only turn `fsync = off` during initial ingestion, and always turn it back `on` for production.
*   **Keep Slim Tables**: Never use `--drop` during the initial import if you plan to run `--append` updates later.
*   **Diff Merging**: If your pipeline falls behind by several days, download and merge minutely updates into hourly/daily files using `osmosis` or `osmium` before running `osm2pgsql --append`. This reduces transaction overhead.

---

### 9. Common Mistakes

1.  **Applying updates out of sequence**: Downloading and applying change sequence `501` before `500`. This leads to missing nodes and key constraint violations.
2.  **Omitting `pg_reload_conf()`**: Modifying postgresql.conf parameters using SQL `ALTER SYSTEM` but forgetting to execute `SELECT pg_reload_conf();` to apply the values, leaving the database running with default slow parameters.

---

### 10. Performance Tips

*   **SSD vs. HDD**: Ingestion performs millions of random disk read/write operations to resolve topological references. Running an import on a mechanical Hard Disk Drive (HDD) can take weeks. **Always use solid-state drives (SSD)** with high write endurance (NVMe).

---

### 11. Interview Questions

1.  **What is the safety risk of turning fsync = off during database imports?**
    *   *Answer*: Disabling `fsync` stops the database from blocking until data is physically flushed to disk. It writes to the operating system file cache instead. If the operating system or server crashes before the cache is written to disk, the database data files will contain partial writes, leading to structural corruption.
2.  **Why do we need the --slim flag when running osm2pgsql in --append mode?**
    *   *Answer*: In append mode, `osm2pgsql` needs to resolve changes to ways and relations. If a way is modified, the importer must check the coordinates of all its nodes. The `--slim` tables act as the persistent coordinate cache inside the database, allowing `osm2pgsql` to look up references. Without `--slim`, updates cannot be resolved.

---

### 12. Principal Engineer Notes

At scale, running `--append` directly on your primary query database causes lock contention, freezing client read requests.
Principal Engineers implement a **Green-Blue Database Swap**:
1.  Run the append updates on a secondary replica database.
2.  Once updates complete and indices are verified, point the API load balancers to the secondary database.
3.  Perform updates on the primary database, then swap them back.
This ensures zero-downtime map rendering.

---

### 13. Homework

1.  **Tuning calculation**: Calculate the correct `--cache` allocation size for a system with 32GB of RAM where PostgreSQL is configured with `shared_buffers = 8GB`.
2.  **SQL exercise**: Write a SQL script that checks the current active settings for `fsync`, `shared_buffers`, and `work_mem` inside PostgreSQL.

---

### 14. Mini Project

Create a shell script that pulls the hourly replication state file, downloads the matching `.osc.gz` update feed, merges it, and runs `osm2pgsql --append` to sync a test PostGIS instance.
