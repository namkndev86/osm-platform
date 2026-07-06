# Phase 4: Importing OSM Data
## Lesson 4.2: osm2pgsql Flex Stylesheet Mapping Configurations

---

### 1. Concept

The **Flexible Output Model** (introduced in modern `osm2pgsql`) allows GIS engineers to write **Lua stylesheets** to define exactly how OpenStreetMap elements are transformed and routed into PostgreSQL tables.
Instead of dumping all features into generic, hardcoded tables (Point, Line, Polygon, Road) with hundreds of unused columns, the Flex model enables:
*   Defining custom table names and columns.
*   Filtering features based on tags *before* they are written to disk.
*   Formatting tags (like casting max speeds to integers or clean JSONB payloads).

---

### 2. Architecture

The following diagram maps how OSM elements pass through our Lua mapping script down to our PostGIS tables:

```
                      OSM PBF Binary Stream
                                |
                                v
                +---------------------------------+
                |      osm2pgsql Ingest Engine    |
                +---------------------------------+
                                |
                     [Callbacks defined in Lua]
                                v
                +---------------------------------+
                |        osm-style.lua            |
                +---------------------------------+
                 /              |                \
   [Node Process]         [Way Process]        [Relation Process]
        |                       |                        |
        v                       v                        v
  Insert POIs              Insert Roads            Insert Buildings
  (Point Geom)          (LineString Geom)           (Polygon Geom)
        |                       |                        |
        v                       v                        v
+---------------+       +---------------+        +---------------+
|   osm_pois    |       |   osm_roads   |        | osm_buildings |
+---------------+       +---------------+        +---------------+
```

---

### 3. Real World Example

In a **Fleet Tracking** or **Smart City** platform, you need a table for building footprints.
Using our custom Lua stylesheet:
1.  Ways containing the tag `building` (like `building=residential` or `building=commercial`) are identified.
2.  Relations where the tag `type=multipolygon` and `building` are present are resolved.
3.  Both are written to a single, clean table `osm_buildings` with only two attribute columns: `name` and `building`, discarding all other metadata.

---

### 4. Why It Exists

In classical OSM mapping (using `hstore` or simple style files):
*   Every single OSM tag is written to a generic `tags` column. This consumes massive amounts of storage (up to 400GB for a global database) and slows down index searches.
*   Custom calculations (like generating a polygon's centroid or identifying if a polygon is a courtyard hole) could not be done during ingestion, requiring heavy post-processing scripts.
*   Lua scripting solves this by offering a lightweight, in-memory script execution container that evaluates tags on-the-fly inside the parsing thread.

---

### 5. How It Works

#### Defining Tables in Lua
We declare tables using `osm2pgsql.define_table`:
```lua
local osm_pois = osm2pgsql.define_table({
    name = 'osm_pois',
    ids = { type = 'any', id_column = 'osm_id', type_column = 'osm_type' },
    columns = {
        { column = 'name', type = 'text' },
        { column = 'geom', type = 'point', projection = 4326 }
    }
})
```

#### Callback Functions
We implement three global callback functions that are executed by `osm2pgsql` for every element:
1.  **`osm2pgsql.process_node(object)`**: Process individual coordinates nodes.
2.  **`osm2pgsql.process_way(object)`**: Process linear paths or closed loops.
3.  **`osm2pgsql.process_relation(object)`**: Process groups of ways/nodes.

Inside these functions, we use `table:insert()` to write data:
```lua
function osm2pgsql.process_node(object)
    if object.tags.amenity then
        osm_pois:insert({
            name = object.tags.name,
            geom = { create = 'point' }
        })
    end
end
```

---

### 6. Code Example

The complete production Lua style script is implemented in our [`osm-style.lua`](file:///home/namnk/ws/github/osm-platform/packages/database/src/osm-style.lua) file.

Here is a snippet showing how `osm2pgsql.process_way` parses and writes road networks:

```lua
-- Define custom LineString table
local osm_roads = osm2pgsql.define_table({
    name = 'osm_roads',
    ids = { type = 'way', id_column = 'osm_id' },
    columns = {
        { column = 'name', type = 'text' },
        { column = 'highway', type = 'text' },
        { column = 'geom', type = 'linestring', projection = 4326 }
    }
})

function osm2pgsql.process_way(object)
    local highway = object.tags.highway
    
    if highway then
        osm_roads:insert({
            name = object.tags.name,
            highway = highway,
            geom = { create = 'line' }
        })
    end
end
```

---

### 7. Folder Structure

```
packages/
└── database/
    └── src/
        └── osm-style.lua     # Ingestion stylesheet configuration
```

---

### 8. Best Practices

*   **Filter Early**: Drop elements that have no tags or whose tags are irrelevant to your business (like `source`, `created_by`, `odbl`). This reduces database write latency.
*   **Geometries Projection**: Define projections in Lua: `projection = 4326` (WGS84 degrees) or `projection = 3857` (Web Mercator meters). The engine handles coordinate transformations on-the-fly during ingestion.
*   **Handle Areas Carefully**: Closed ways can represent lines (like roundabouts) or polygons (like lakes). If a closed way is tagged with `highway`, treat it as a line. If tagged with `natural=water`, treat it as a polygon.

---

### 9. Common Mistakes

1.  **Omitting `is_closed` checks for Polygons**: Attempting to insert an open LineString into a column defined with `type = 'polygon'`. This causes ingestion failures. Always verify `object.is_closed` inside `process_way` before writing to a polygon table.
2.  **Not handling relations**: Forgetting that complex polygons (like courtyards or administrative areas) are stored in **relations**. If you only process ways, your map will be missing holes and large boundary regions.

---

### 10. Performance Tips

*   **Garbage Collection**: Lua's garbage collector can fall behind when processing millions of short-lived objects. If your import slows down, trigger garbage collection manually inside your Lua callbacks or adjust your script to avoid creating unnecessary temporary tables or string allocations.

---

### 11. Interview Questions

1.  **What is the difference between 'line' and 'linestring' geometries in osm2pgsql Lua definitions?**
    *   *Answer*: In Lua table definitions, `type = 'linestring'` forces the output to be a standard LineString geometry. Inside the way processor callback, `geom = { create = 'line' }` instructs `osm2pgsql` to automatically split ways that are closed loops into open lines, or keep them as LineStrings, checking topology constraints.
2.  **How can we extract the center coordinates of a polygon during ingestion using the Flex model?**
    *   *Answer*: You can define a column with `type = 'point'` in your polygon table configuration, and inside the callbacks, pass the area geometry using `geom = { create = 'centroid' }` or `geom = { create = 'point_on_surface' }` to write the computed center point directly.

---

### 12. Principal Engineer Notes

At scale, writing a single Lua stylesheet to handle *everything* creates a massive single-point of failure. Enterprise systems split ingestion: they run one import with a style sheet optimized for **routing** (producing a road topology schema), and a separate import run with a style sheet optimized for **vector tiles** (producing simplified layers for map display). This isolates schema modifications and optimizes execution performance.

---

### 13. Homework

1.  **Lua script edit**: Modify `osm-style.lua` to add a new column `maxspeed_mph` which reads the `maxspeed` tag, converts the value to an integer, and calculates the speed in miles per hour if the source value is in km/h.
2.  **Schema verify**: Write down the DDL schema generated by `osm2pgsql` for the `osm_pois` table.

---

### 14. Mini Project

Write a mock Lua test script that simulates `osm2pgsql` callback parsing: pass a coordinate object and verify that it correctly structures output database records.
