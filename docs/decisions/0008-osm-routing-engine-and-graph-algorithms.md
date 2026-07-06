# ADR-0008: OSM Routing Engine & Graph Algorithms

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To build route planning, logistics scheduling, and fleet tracking systems, we need an engine to calculate the shortest path between coordinates over the road network. We must decide:
1.  **Routing Engine Backend**: Evaluate OSRM, Valhalla, and GraphHopper.
2.  **Routing Graph Algorithm**: Contraction Hierarchies (CH) versus Multi-Level Dijkstra (MLD).
3.  **Frontend Route Overlay Design**: How route calculations are initiated and painted on the client.

---

## 2. Options Considered

### Option A: Valhalla
*   **Summary**: A tile-based routing engine written in C++.
*   **Pros**: Dynamic costing (supports changing vehicle size, weight, avoiding certain roads at runtime).
*   **Cons**: Slightly slower query speeds compared to preprocessed Contraction Hierarchies. Graph build times are longer.

### Option B: OSRM (Open Source Routing Machine) (Selected)
*   **Summary**: High-performance routing engine written in C++ that processes networks into spatial memory arrays.
*   **Pros**:
    *   **Microsecond Queries**: Responds in under 1 millisecond for routing paths, and handles massive distance matrices (e.g. $1000 \times 1000$ points) extremely fast.
    *   **Active Community**: The reference engine for fast point-to-point calculation.
*   **Cons**: Memory-intensive. Traditional Contraction Hierarchies (CH) require rebuilding the entire graph if we change profiles (e.g. switching from car to foot).

### Option C: GraphHopper
*   **Summary**: Java-based routing engine designed for customization.
*   **Pros**: Easy to extend in Java; supports fast CH routing.
*   **Cons**: Garbage collection latency. Consumes high RAM under heavy concurrent loads.

---

## 3. Decision

We chose **Option B (OSRM)** with the **Multi-Level Dijkstra (MLD)** algorithm pipeline. MLD splits the road network into hierarchical partition blocks (cells), which enables:
1.  **Fast Extraction**: Separates partition from custom profile customization, allowing updates in seconds.
2.  **Turn-by-turn API**: Exposes clean JSON coordinates that MapLibre can ingest directly.

---

## 4. Graph Construction Pipeline

```
Raw PBF Extract (.osm.pbf)
          |
          |  (1) osrm-extract (Generates topological road segments based on car.lua profile)
          v
OSM Network Files (.osrm)
          |
          |  (2) osrm-partition (Divides network cells hierarchically)
          v
Partition Data (.osrm.partition)
          |
          |  (3) osrm-customize (Updates speeds and turn restrictions)
          v
Finalized Graph (.osrm.hsgr / .osrm.datasource)
          |
          |  (4) osrm-routed (Exposes port 5000 API)
          v
    API Server
```

---

## 5. Security & Verification Impact

*   **Security**: The OSRM container runs locally and does not expose ports publicly. Access is gated at the local dashboard layer.
*   **Verification**: The script `verify-routing.sh` queries OSRM for a route between two coordinates in Liechtenstein, verifying a successful 200 OK and GeoJSON geometry payload.
