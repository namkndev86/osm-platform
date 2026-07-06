# Phase 7: Routing & Network Analysis
## Lesson 7.3: Custom Costing and Turn-by-Turn APIs

---

### 1. Concept

Calculating the shortest mathematical path (by distance) is rarely what users want. A production GIS platform must evaluate **Costing Profiles** (which incorporate speed limits, road surfaces, vehicle dimension limits, toll avoidance, and turn penalties).
Once a route is computed, the engine must return a structured API response containing **GeoJSON geometries** for client map displays and **Turn-by-Turn step instructions** (e.g. "In 200m, turn left onto Main St") for navigation displays.

---

### 2. Architecture

The following diagram maps the query lifecycle of a turn-by-turn routing request:

```
                          Client API Request
          (Start/End Coordinates, Vehicle Profile, Toll Avoidance)
                                   |
                                   v
             /---------------------------------------------\
            /                                               \
    Costing Evaluation                               Graph Traversal
   * Check vehicle weight limits                   * Snap coordinates to nearest road edges
   * Apply turn penalties (e.g. no left turn)     * Execute bidirectional search
   * Avoid toll gate segments                      * Retrieve geometry coordinate lists
            \                                               /
             \                                             /
              v                                           v
         +-----------------------------------------------------+
         |        JSON Assembler (Directions & Geometry)       |
         +-----------------------------------------------------+
                                   |
                                   v
                           HTTP API Response
          (Distance, Duration, Steps Instructions, GeoJSON Path)
```

---

### 3. Real World Example

In a **Fleet Routing Platform for Trucks**:
*   A delivery truck is carrying heavy hazardous materials (`hazmat=true`) and has a height clearance constraint of `3.8m`.
*   The API client requests a route using the `truck` profile, passing these dimensions.
*   The costing solver penalizes residential streets, avoids low clearance bridges, and bypasses tunnels that restrict hazardous loads, returning a route that keeps the truck on industrial highways.

---

### 4. Why It Exists

*   **Complex Turn Penalties**: OSM roads aren't just lines; they have relations defining restricted turns (e.g. no U-turns at specific coordinates). The router must model these turn restrictions during graph traversal, otherwise, it will generate illegal routes.
*   **Structured API Contracts**: Client applications need standardized responses. Standardizing routing responses (such as OSRM's V1 API or Valhalla's JSON structures) ensures that frontend widgets (like MapLibre direction controllers) can parse paths and steps without custom adapters.

---

### 5. How It Works

#### Costing Solvers
Costing is evaluated inside the edge traversal loop. For each traversed edge, the solver computes:
$$\text{Cost} = \frac{\text{Length of Road Segment}}{\text{Speed Factor}} \times \text{Penalties}$$
Penalties are multiplier coefficients applied based on attributes:
*   `avoid_tolls`: Adds a $10.0$ multiplier penalty to toll gates, forcing the search to prioritize free routes.
*   `surface=unpaved`: Adds a penalty to gravel/dirt roads to keep standard vehicles on paved asphalt.
*   `turn_bias`: Adds a cost penalty (e.g. 15 seconds) for left turns across oncoming traffic, making routes favor right turns.

#### Structured Turn-by-Turn Responses
A routing API response typically contains:
1.  **Overview**: Total distance (meters) and duration (seconds).
2.  **Geometry**: GeoJSON LineString representing the route coordinate path.
3.  **Legs & Steps**: Arrays of steps representing distinct instructions:
    *   `maneuver`: Type of action (turn right, exit roundabout, merge).
    *   `name`: Road name.
    *   `distance`/`duration` for this specific step.

---

### 6. Code Example

Here is a typical OSRM API JSON request and response contract payload for client navigation widgets:

```json
// 1. OSRM API Query Contract (HTTP GET)
// http://localhost:5000/route/v1/driving/9.521,47.161;9.528,47.165?geometries=geojson&steps=true

// 2. OSRM API Response Contract
{
  "code": "Ok",
  "routes": [
    {
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [9.521, 47.161],
          [9.524, 47.163],
          [9.528, 47.165]
        ]
      },
      "legs": [
        {
          "summary": "Main St, Highway 12",
          "weight": 142.5,
          "duration": 120.4,
          "distance": 1250.0,
          "steps": [
            {
              "name": "Main St",
              "duration": 50.2,
              "distance": 500.0,
              "maneuver": {
                "type": "depart",
                "instruction": "Depart North on Main St"
              }
            },
            {
              "name": "Highway 12",
              "duration": 70.2,
              "distance": 750.0,
              "maneuver": {
                "type": "turn",
                "modifier": "right",
                "instruction": "Turn right onto Highway 12"
              }
            }
          ]
        }
      ],
      "weight_name": "routability",
      "weight": 142.5,
      "duration": 120.4,
      "distance": 1250.0
    }
  ],
  "waypoints": [
    {
      "name": "Main St",
      "location": [9.52101, 47.16102]
    },
    {
      "name": "Highway 12",
      "location": [9.52802, 47.16503]
    }
  ]
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── components/
            └── MapContainer.tsx # Ingests OSRM V1 API JSON response payloads
```

---

### 8. Best Practices

*   **Fallback Costing**: Always design a fallback costing profile. If a truck route cannot find a valid highway path due to severe weight/height restrictions, return a warning informing the user rather than failing with an empty route.
*   **Snap Radius**: Configure coordinate snapping parameters. When coordinates are in the middle of a lake or field, set a search limit (e.g. `radiuses=100`) to prevent OSRM from snapping nodes to roads that are miles away.
*   **Coordinate Geometry Encoding**: For long routes (e.g., cross-country), use **Polyline encoding** (`polyline6`) instead of raw GeoJSON coordinates to reduce the HTTP response size by over 90%.

---

### 9. Common Mistakes

1.  **Ignoring Turn Restrictions**: Writing a routing solver that ignores turn restrictions. This leads to generating directions that instruct drivers to perform illegal left turns at busy intersections.
2.  **Hardcoding Speed Limits**: Assuming a road class always has a static speed limit (e.g. primary roads = 80 km/h). Speed limits vary drastically across countries. Always read the speed limit values from raw OSM tags (like `maxspeed`) during graph extraction.

---

### 10. Performance Tips

*   **Distance Matrices**: When calculating a distance matrix (for TSP routing optimization), do not request detailed geometries (`overview=false`). Querying coordinate arrays slows down matrix compilation and wastes network bandwidth.

---

### 11. Interview Questions

1.  **How are turn restrictions represented in OpenStreetMap and handled by routers?**
    *   *Answer*: Turn restrictions are represented in OSM as **Relations** of type `restriction` containing three members: a `from` way, a `via` node (or way), and a `to` way, along with a tag like `restriction=no_left_turn`. During graph preprocessing, the router splits graph edges at the `via` intersection and applies high cost weights (or breaks the adjacency edge) to prevent the traversal from matching the restricted sequence.
2.  **What is the benefit of Polyline encoding over GeoJSON coordinates in API payloads?**
    *   *Answer*: GeoJSON coordinates are represented as verbose JSON arrays of floats (e.g. `[9.521345, 47.161245]`), which consumes substantial character bytes. Polyline encoding converts coordinate floats into integers, calculates coordinate deltas, encodes them into a base64-like string using 5-bit character blocks, reducing payload size by up to 10x.

---

### 12. Principal Engineer Notes

For high-availability ride-hailing applications (like **Grab** or **Uber**), turn instructions must be localized.
API engines match step maneuver tags to a translation dictionary (e.g. transforming `turn right` to localized instructions based on browser headers), keeping internationalization logic decoupled from the routing graph core.

---

### 13. Homework

1.  **Contract Design**: Write a TypeScript interface mapping the OSRM Route response steps payload.
2.  **Calculations**: Convert the distance `1250.0m` and duration `120.4s` into user-friendly localized miles and minutes strings.

---

### 14. Mini Project

Write a simple JavaScript parser that reads OSRM step instructions and formats them into a clean HTML navigation directions list widget.
