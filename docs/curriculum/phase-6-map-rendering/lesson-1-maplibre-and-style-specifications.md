# Phase 6: Map Rendering
## Lesson 6.1: MapLibre GL JS & The Style JSON Specifications

---

### 1. Concept

**MapLibre GL JS** is a high-performance, open-source library that renders interactive maps from vector tiles and styles using WebGL. 
The mapping layers and visual designs are defined using a structured configuration file called the **Mapbox Style Specification** (Style JSON). This stylesheet directs the map canvas engine how to parse, color, and layer spatial vector sources (such as roads, boundaries, and POIs).

---

### 2. Architecture

The following diagram maps the client-side rendering pipeline inside MapLibre:

```
                  Client Style Sheet (public/style.json)
                                   |
                                   v
             /---------------------------------------------\
            /                                               \
    Sources (Vector URLs)                            Layers (Visual style rules)
   * osm_pois (Point tiles)                         * background (canvas base color)
   * osm_roads (LineString tiles)                   * buildings-fill (fill paint)
   * osm_buildings (Polygon tiles)                  * roads-primary (stroke lines)
            \                                               /
             \                                             /
              v                                           v
         +-----------------------------------------------------+
         |              MapLibre WebGL Canvas Renderer         |
         +-----------------------------------------------------+
```

---

### 3. Real World Example

In a **Logistics Dashboard**, you want primary highways to stand out in a bright purple color while local streets fade into a dark slate background.
Using the Style JSON, you define two separate rendering layers pointing to the same `osm_roads` source. You apply a filter to the first layer `["in", "highway", "motorway", "primary"]` and paint it purple with a wide line width, while filtering all other values in the second layer and painting them thin slate grey.

---

### 4. Why It Exists

Prior to WebGL map engines:
*   Styling maps was done entirely on the server. If you wanted to switch the map from "light mode" to "dark mode", you had to clear the server caches and request new image tiles, causing high network delay.
*   By sending raw geometries as vector tiles and styling them on the client via Style JSON, the browser can re-color, hide, or animate layers instantly inside the GPU without making any new network requests.

---

### 5. How It Works

#### Style JSON Key Elements
A standard map style contains these root properties:
1.  **`version`**: Must be `8`.
2.  **`sources`**: Declares geographic data feeds (vector, raster, geojson, image, video).
    *   *Example*:
        ```json
        "osm_roads": {
          "type": "vector",
          "tiles": ["http://localhost:3000/osm_roads/{z}/{x}/{y}.mvt"]
        }
        ```
3.  **`layers`**: Ordered list of styling instructions. Layers at the top of the array are drawn first (background), and layers at the bottom are drawn last (labels/POIs drawn on top of roads).
    *   *Layer Types*: `background`, `fill`, `line`, `symbol`, `circle`, `heatmap`, `fill-extrusion`.

#### MapLibre Expressions
Expressions allow dynamic styling based on zoom level or feature tags:
*   `["get", "property_name"]`: Retrieves a feature tag.
*   `["match", expression, value1, paint1, ..., default]`: Equivalent to a switch-case statement.
*   `["interpolate", ["linear"], ["zoom"], zoom1, val1, zoom2, val2]`: Smoothly interpolates values (like line-width) across zoom levels.

---

### 6. Code Example

The complete production dark style sheet is implemented in our [`style.json`](file:///home/namnk/ws/github/osm-platform/packages/frontend/public/style.json) file.

Here is a snippet showing how we interpolate road widths dynamically based on the camera zoom level:

```json
{
  "id": "roads-primary",
  "type": "line",
  "source": "osm_roads",
  "source-layer": "osm_roads",
  "filter": ["in", "highway", "motorway", "primary"],
  "paint": {
    "line-color": "#c084fc",
    "line-width": [
      "interpolate",
      ["linear"],
      ["zoom"],
      12, 1.5,
      16, 5.0
    ]
  }
}
```

---

### 7. Folder Structure

We organize client assets and component layouts within the frontend workspace:

```
packages/
└── frontend/
    ├── public/
    │   └── style.json        # Vector styling stylesheet
    └── src/
        ├── app/
        │   └── page.tsx      # Entry dashboard portal
        └── components/
            └── MapContainer.tsx # MapLibre wrapper
```

---

### 8. Best Practices

*   **Layer Filtering**: Keep filters clean. Use the `"source-layer"` attribute to match the target layer name returned by your vector tile server (e.g. Martin dynamic tables).
*   **Scale Font Sizes**: Use text-size interpolation (`"text-size": ["interpolate", ...]`) to prevent text labels from clumping together and overlapping at low zoom levels.
*   **Minimize Redraws**: Avoid triggering state changes in React that re-initialize the entire MapLibre `Map` constructor. Preserve the map instance in a React `useRef` and modify styles dynamically using `map.setPaintProperty()`.

---

### 9. Common Mistakes

1.  **Mismatched `source-layer`**: Forgetting to define the `source-layer` string in vector sources. Vector tiles can bundle multiple layers inside a single file; without `source-layer` matching, the map canvas remains blank.
2.  **Mixing React State and Canvas Rendering**: Attempting to draw dynamic GeoJSON elements by constantly recreating MapLibre sources. This results in visual stuttering. Always call `(map.getSource('id') as GeoJSONSource).setData(data)` to update coordinate elements cleanly in-memory.

---

### 10. Performance Tips

*   **Filter unused labels**: Do not request text rendering for minor streets at zoom levels below 14. This prevents WebGL text-stencil memory allocations from overloading client devices.

---

### 11. Interview Questions

1.  **What is the purpose of the source-layer attribute in MapLibre Style JSON?**
    *   *Answer*: Vector tile files (.mvt) can package multiple distinct tables of data (e.g., roads, buildings, water boundaries) into a single coordinate grid. The `source-layer` attribute tells MapLibre which specific dataset within that vector tile file to filter and draw for that styling layer.
2.  **Explain how the interpolate expression works in MapLibre styling.**
    *   *Answer*: The `interpolate` expression calculates values continuously between stops. For example, `["interpolate", ["linear"], ["zoom"], 12, 2, 16, 10]` linearly increases the paint property (like circle-radius) from 2 pixels at zoom level 12 to 10 pixels at zoom level 16, preventing abrupt size steps during map zooming.

---

### 12. Principal Engineer Notes

When designing global GIS platforms, Style JSON files are kept modular.
Engineers construct automated build scripts that compile a root style schema into distinct sub-styles (e.g., creating a translation-localized stylesheet, or compiling a lightweight style file optimized for mobile browsers), keeping configurations DRY (Don't Repeat Yourself).

---

### 13. Homework

1.  **Style Edit**: Modify `public/style.json` to change the background base color from dark black (`#0a0a0c`) to dark navy blue.
2.  **Expression Writing**: Write a MapLibre match expression that sets building colors based on the `building` tag value: `#3b82f6` for commercial, and `#10b981` for residential.

---

### 14. Mini Project

Write a React hook that accepts a color palette object and programmatically updates the map layer background and road paint properties on-the-fly.
