# Phase 14: Geohash Grid Maps & Spatial Aggregations
## Lesson 14.3: Thematic Choropleth Maps & Data Visualization

---

### 1. Concept

A **Choropleth Map** (or Thematic Grid Map) is a map where geographic areas (such as administrative bounds or grid cells) are colored proportionally to the value of a data variable (such as population density, income levels, or POI counts). In WebGL mapping canvases, colors are applied dynamically using data-driven style expressions.

---

### 2. Architecture

The following diagram maps the client-side color interpolation rendering path:

```
                          GeoJSON FeatureCollection Input
                       * Features contain property: {"count": 12}
                                         |
                                         v
                         [MapLibre WebGL Fill Layer]
                         * Evaluate fill-color expression
                                         |
             /---------------------------+---------------------------\
            /                            |                            \
     (count <= 1)                   (count: 5-15)                 (count >= 30)
            |                            |                            |
            v                            v                            v
       Green Fill                  Orange Fill                    Red Fill
       (#22c55e)                    (#f97316)                    (#ef4444)
```

---

### 3. Real World Example

In a **Logistics Fleet Ingestion Feed**:
*   A shipping manager needs to identify cities containing high package delivery volumes.
*   **Without Choropleth Maps**: The manager sees a cluttered map covered in overlapping markers, making it difficult to identify shipping volume distributions.
*   **With Choropleth Maps**: The map groups locations into geohash grid cells, coloring cells with higher counts red and lower counts green. The manager instantly identifies bottleneck areas, optimizing route planning.

---

### 4. Why It Exists

*   **Prevent UI lag**: Rendering thousands of markers inside browser DOM layers causes page lags. Choropleth fill grids aggregate data into a smaller number of polygon cells, which are rendered on the GPU in a single draw pass.
*   **Cognitive clarity**: Grid coloring highlights spatial patterns (clusters, outliers, corridors) clearly, avoiding the visual clutter of individual markers.

---

### 5. How It Works

#### MapLibre Fill Layers
We define a `fill` type layer and bind its color to the `count` property using step or linear interpolation expressions:
```typescript
map.addLayer({
  id: 'geohash-layer',
  type: 'fill',
  source: 'geohash-source',
  paint: {
    'fill-color': [
      'interpolate',
      ['linear'],
      ['get', 'count'],
      1, '#22c55e',   // Low density (Green)
      5, '#eab308',   // Medium-Low density (Yellow)
      15, '#f97316',  // Medium-High density (Orange)
      30, '#ef4444'   // High density (Red)
    ],
    'fill-opacity': 0.45
  }
});
```

#### Step vs Interpolate Expressions
*   **`step`**: Applies colors in distinct blocks (e.g. any count between 1 and 5 is solid green, 5 to 15 is solid yellow).
*   **`interpolate`**: Calculates smooth color gradients between breakpoints (e.g., a cell with count 3 is colored a green-yellow mix, creating a smooth visual heatmap).

---

### 6. Code Example

Our WebGL choropleth style generator is implemented inside [`MapContainer.tsx`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/components/MapContainer.tsx).

Here is the JavaScript configuration block that registers a dynamic choropleth grid layer in MapLibre GL JS:

```typescript
import maplibregl from 'maplibre-gl';

export function addChoroplethGridLayer(map: maplibregl.Map, sourceId: string, layerId: string) {
  map.addSource(sourceId, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] }
  });

  map.addLayer({
    id: layerId,
    type: 'fill',
    source: sourceId,
    paint: {
      // Data-driven color ramp interpolation
      'fill-color': [
        'interpolate',
        ['linear'],
        ['get', 'count'],
        1, '#22c55e',   // Green
        5, '#eab308',   // Yellow
        15, '#f97316',  // Orange
        30, '#ef4444'   // Red
      ],
      'fill-opacity': 0.40,
      'fill-outline-color': 'rgba(255, 255, 255, 0.25)' // Subtle grid borders
    }
  });
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── components/
            └── MapContainer.tsx # Implements WebGL grid styling layers
```

---

### 8. Best Practices

*   **Normalize boundaries**: Map grids can be hard to interpret if cells contain different dimensions (e.g. comparing geohash cells at different latitudes). Keep comparisons focused on localized regions to maintain consistent cell widths.
*   **Subtle borders**: Style cell borders with low opacity (e.g. `rgba(255, 255, 255, 0.2)`) to help users distinguish adjacent grid boxes without cluttering the map.

---

### 9. Common Mistakes

1.  **Omitting empty cells**: Returning geohash cells with count 0. This fills the map with empty polygons, slowing down rendering. Filter out empty cells in SQL: `HAVING count(*) > 0`.
2.  **Hardcoding color ranges**: Hardcoding static count breakpoints (e.g., assuming max count is 30). If the dataset updates and max count rises to 1,000, all cells will be colored solid red. For production, query the dataset first to find max counts and adjust breakpoints dynamically (using quantiles or natural breaks).

---

### 10. Performance Tips

*   **Use GPU Interpolation**: Define color expressions directly in the MapLibre stylesheet. This allows color calculations to execute on the GPU, avoiding CPU bottlenecks and keeping animations smooth.

---

### 11. Interview Questions

1.  **Explain the difference between step and interpolate expressions in MapLibre paint styles.**
    *   *Answer*: A `step` expression maps values to discrete intervals, assigning a solid color to each range (e.g., any value between 1 and 5 is solid green). An `interpolate` expression calculates smooth color gradients between breakpoints, generating mixed colors for intermediate values (e.g. a value of 3 is colored a green-yellow mix).
2.  **How do you handle grid maps where a single cell has a count of 5,000 while all other cells are between 1 and 10?**
    *   *Answer*: This represents a skewed distribution. If we use linear interpolation, the cell with 5,000 will be red, while all other cells will be green, hiding variations in the lower range. To resolve this, we use **logarithmic interpolation** (`['log10', ['get', 'count']]`) or classify values into quantiles (e.g. separating values into groups containing equal numbers of records) to balance colors.

---

### 12. Principal Engineer Notes

At global analytical scale (like **ArcGIS Online** or **Kepler.gl**), grid cells are rendered in 3D.
Fill layers are configured with `fill-extrusion` properties, extruding cells vertically based on count values to create interactive 3D bar chart maps.

---

### 13. Homework

1.  **Interpolation math**: Write out the MapLibre style expression for a 3-step color ramp (low, medium, high) using hex colors.
2.  **Visual comparison**: Compare a 2D choropleth grid map with a WebGL point heatmap, identifying which layout is better for commercial site selections.

---

### 14. Mini Project

Build a React mapping dashboard that loads POI density grids from `/api/analytics/geohash` and renders them with a step color ramp.
