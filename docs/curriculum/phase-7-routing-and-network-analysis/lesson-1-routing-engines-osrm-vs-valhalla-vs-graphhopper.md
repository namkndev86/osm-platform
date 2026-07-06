# Phase 7: Routing & Network Analysis
## Lesson 7.1: Routing Engines (OSRM vs Valhalla vs GraphHopper)

---

### 1. Concept

A **Routing Engine** is a specialized spatial server that computes pathfinding requests over a geographic network graph. Standard relational databases (including PostGIS) are not optimized to traverse graphs because recursive joining operations over millions of road edges are highly CPU and I/O intensive. Routing engines construct dedicated in-memory data structures (like adjacency lists and shortcut tables) from OpenStreetMap PBF dumps to answer path queries in under a millisecond.

The three primary open-source routing engines are:
1.  **OSRM (Open Source Routing Machine)** (C++)
2.  **Valhalla** (C++)
3.  **GraphHopper** (Java)

---

### 2. Architecture

The following diagram maps the structural differences between these engines:

```
                           Raw OSM Dataset (.osm.pbf)
                                       |
             /-------------------------+-------------------------\
            /                          |                          \
       OSRM (C++)                Valhalla (C++)              GraphHopper (Java)
   * Static memory arrays     * Tile-based graph           * Java Graph object
   * Global monolithic files  * Dynamic load-on-demand     * Customizable profiles
   * Microsecond speeds       * Smaller RAM footprint      * Fast preprocessed CH
   * Hardcoded profile speeds * Runtime costing changes    * Extendable in JVM
```

---

### 3. Real World Example

If you are running a **Last-Mile Delivery** fleet:
*   **OSRM**: Ideal for calculating a $1000 \times 1000$ distance matrix to optimize dispatch routes. Its static preprocessed graph allows it to solve millions of node distances in seconds.
*   **Valhalla**: Ideal if you have trucks of different heights. Instead of compiling separate graphs for every truck size, you pass the truck's height and weight dynamically in the API request, and Valhalla filters out low clearance bridges on-the-fly.

---

### 4. Why It Exists

*   **Topological Integrity**: OSM roads are split into unconnected segments that must be woven into a contiguous topological network (representing intersection nodes, one-ways, speed restrictions, and turn penalties).
*   **Execution Speed**: Standard database tables cannot compute vehicle routing paths instantly. Pre-compiled routing graphs organize road segments into indexed cache lines matching the CPU's memory hierarchy to achieve microsecond traversals.

---

### 5. How It Works

#### In-Depth Comparison

| Metric | OSRM (Open Source Routing Machine) | Valhalla | GraphHopper |
| :--- | :--- | :--- | :--- |
| **Language** | C++14 | C++17 | Java |
| **Memory Strategy** | Large monolithic static memory | Tile-based (dynamically loads tiles) | Java heap allocations |
| **Costing Profiles** | Static (calculated during build) | Dynamic (calculated at runtime) | Pre-defined and Hybrid |
| **Algorithms** | Contraction Hierarchies, MLD | Dynamic Dijkstra, A-Star | Contraction Hierarchies, Landmark |
| **Best Use Case** | Mass matrix routing, high-speed routing | Custom vehicle dimensions, global maps | Java enterprise integration |

---

### 6. Code Example

The OSRM graph preprocessor build pipeline is automated in our [`build-osrm.sh`](file:///home/namnk/ws/github/osm-platform/packages/database/build-osrm.sh) script.

Here is the command sequence for building and starting the routing engine backend:

```bash
# 1. Run topological road extraction using the car profile
docker run --rm -v "$(pwd)/data:/data" osrm/osrm-backend:latest \
  osrm-extract -p /profile/car.lua /data/region.osm.pbf

# 2. Run cell partitioning for Multi-Level Dijkstra (MLD)
docker run --rm -v "$(pwd)/data:/data" osrm/osrm-backend:latest \
  osrm-partition /data/region.osrm

# 3. Customize the partition weights
docker run --rm -v "$(pwd)/data:/data" osrm/osrm-backend:latest \
  osrm-customize /data/region.osrm

# 4. Start the routing API server
docker run -d --name osrm-server -p 5000:5000 -v "$(pwd)/data:/data" osrm/osrm-backend:latest \
  osrm-routed --algorithm mld /data/region.osrm
```

---

### 7. Folder Structure

```
packages/
└── database/
    ├── build-osrm.sh         # [NEW] Preprocessing pipeline script
    ├── verify-routing.sh     # [NEW] Verifies API response
    └── docker-compose.yml    # Runs OSRM as a background service
```

---

### 8. Best Practices

*   **Avoid Monolithic Rebuilds**: When using OSRM's MLD algorithm, utilize `osrm-customize` to update speeds and traffic factors without running the slow `osrm-extract` step again from scratch.
*   **Tile Partitioning for Valhalla**: For global Valhalla routing, partition tiles onto separate storage drives (SSDs) and set up a memory-mapped cache (`mmap`) to load tiles on-demand, keeping RAM usage low.
*   **Isolate Preprocessing**: Never run OSRM extraction on your live production routing server. Building graphs consumes 100% CPU and massive RAM; always run extraction on an isolated build server, zip the output `.osrm` folder, and deploy it to the production server.

---

### 9. Common Mistakes

1.  **Running out of RAM during OSRM build**: Attempting to extract the North America or Europe PBF extract on a system with only 16GB of RAM. The `osrm-extract` step will run out of memory and get killed by the OS kernel. (Europe requires at least 64GB of RAM for extraction).
2.  **Mismatched Profiles**: Extracting the graph using the `foot.lua` profile but querying it as a driving profile, yielding paths that route vehicles down sidewalks and pedestrian bridges.

---

### 10. Performance Tips

*   **Unlock CPU pinning**: Use the `-t` flag in OSRM extraction to match the exact number of physical CPU cores, avoiding scheduler context-switch overhead during parallel extraction runs.

---

### 11. Interview Questions

1.  **Why is Valhalla referred to as a tile-based routing engine?**
    *   *Answer*: Unlike OSRM which loads the entire country's graph into one contiguous memory space, Valhalla divides the road network into hierarchical, geographic grid tiles. The engine only loads the tiles intersecting the active route query path on-demand, allowing global routing to run on cheap devices with limited RAM.
2.  **What is the difference in profile modifications between OSRM and Valhalla?**
    *   *Answer*: OSRM requires running the preprocessor pipeline (`osrm-extract` with Lua styles) to bake speeds and turn restrictions directly into the static memory graph file before launch. Valhalla evaluates routing costs dynamically during the HTTP request, allowing the client to specify costing profiles (avoiding tolls, truck width, etc.) on-the-fly without rebuilding the graph.

---

### 12. Principal Engineer Notes

At enterprise scale (like **Tesla** navigating vehicles globally), routing engines are clustered.
Because route requests have a high geographic locality (users query routes near their current location), CDNs or API routers route queries to region-specific routing instances (e.g. hitting a West Coast Valhalla cluster for California routes), keeping memory footprints isolated and latency low.

---

### 13. Homework

1.  **Configuration Check**: Compare the JSON response format of OSRM's `route` API with Valhalla's `route` API.
2.  **RAM Sizing**: Research the RAM size required to run `osrm-extract` on the full Planet PBF file using the car profile.

---

### 14. Mini Project

Create a node script that monitors the virtual memory usage of the `osrm-routed` process while handling a burst of 5,000 concurrent matrix requests.
