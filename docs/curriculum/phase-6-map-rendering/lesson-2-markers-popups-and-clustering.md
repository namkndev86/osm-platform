# Phase 6: Map Rendering
## Lesson 6.2: Dynamic HTML Markers, Popups & Point Clustering

---

### 1. Concept

Web maps often need to display thousands of Point elements (such as delivery vehicles, warehouse pins, or store locations). Renders are divided into two client-side methods:
1.  **Canvas Circle Layers (WebGL)**: Drawing points directly into the WebGL frame buffer as styled circles (optimal for performance, handling over 100,000 features).
2.  **HTML Markers (DOM)**: Appending absolute-positioned HTML elements on top of the map canvas (ideal for rich CSS designs and hover animations, but limited in performance).

When handling large datasets, **Point Clustering** (combining adjacent pins into a single bubble showing the feature count) prevents screen clutter and optimizes client RAM.

---

### 2. Architecture

The following diagram maps how points are dynamically aggregated and displayed based on zoom level:

```
           [High Zoom: High Detail]                 [Low Zoom: Cluster Aggregation]
           
              +----+   +----+                            +-----------------+
              | POI|   | POI|                            |   Cluster (20)  |
              +----+   +----+                            +-----------------+
             (Separated Pins)                             (Grouped Bubble)
```

---

### 3. Real World Example

In a **Food Delivery Platform**:
*   **High Zoom (Streets)**: Individual restaurants are shown as distinct icons on the map.
*   **Low Zoom (City View)**: Instead of showing 10,000 restaurant markers overlapping each other, the map shows regional cluster bubbles (e.g. "500 Restaurants in this area"). Clicking the bubble zooms in and expands it.

---

### 4. Why It Exists

Adding 5,000 raw HTML DOM elements onto a web page causes severe layout bottlenecks. As the user drags the map, the browser must recalculate coordinates and redraw every single marker DOM node at 60 FPS, resulting in visual lag.
Clustering and WebGL circle rendering exist to:
1.  **Reduce DOM Node Count**: Restrict the number of active HTML elements on the screen to only what is visible.
2.  **Aggregate Spatial Counts**: Perform hierarchical spatial grouping using indexes (like $K$-D Trees) to group points that overlap at the current zoom factor.

---

### 5. How It Works

#### WebGL Circle vs HTML Marker

| Attribute | Canvas Circle Layers (WebGL) | HTML Markers (DOM) |
| :--- | :--- | :--- |
| **Render Context** | Inside WebGL context | Appended to standard HTML DOM |
| **Max Features** | $100,000+$ (GPU accelerated) | $\approx 200 - 500$ (CPU bottleneck) |
| **CSS Capabilities** | Restricted to WebGL properties | Full CSS (animations, transitions, tailwind) |
| **Event Listeners** | Handled via pixel collision checks | Native DOM events (`onClick`, `onHover`) |

#### In-Browser Clustering: Supercluster
To perform point clustering in React, we load a GeoJSON source into MapLibre with clustering enabled:
```javascript
map.addSource('pois-source', {
  type: 'geojson',
  data: myGeoJSONData,
  cluster: true,
  clusterMaxZoom: 14, // Max zoom to cluster points
  clusterRadius: 50 // Bounding search radius in pixels
});
```
The internal engine uses a fast $K$-D Tree structure to evaluate point proximity, dynamically grouping nodes and serving them as cluster features containing the tag `point_count`.

---

### 6. Code Example

The hover popup logic is implemented in our [`MapContainer.tsx`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/components/MapContainer.tsx) component.

Here is a TypeScript snippet showing how to register click-to-popup logic on MapLibre vector elements:

```typescript
// Click listener for POI circle layer
map.on('click', 'pois-circle', (e) => {
  if (!e.features || e.features.length === 0) return;
  
  const feature = e.features[0];
  const props = feature.properties || {};
  const coord = (feature.geometry as any).coordinates;
  
  // Create a structured popup instance
  new maplibregl.Popup()
    .setLngLat(coord)
    .setHTML(`
      <div class="popup-box">
        <h3>${props.name || 'Unnamed Place'}</h3>
        <p>Category: ${props.amenity || props.shop || 'POI'}</p>
      </div>
    `)
    .addTo(map);
});
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── components/
            └── MapContainer.tsx # Implements WebGL POI circles and hover popups
```

---

### 8. Best Practices

*   **Filter out empty names**: Do not display empty labels on your map. Always verify `props.name` is not null or empty before setting popup text contents.
*   **Recycle DOM Nodes**: If you must use HTML markers, use a rendering pattern that mounts and unmounts markers based on the map's viewport bounds (`map.getBounds()`).
*   **Prevent Event Bubbling**: When a user clicks a popup close button, prevent the event from bubbling down to the map canvas, which would trigger a map click event.

---

### 9. Common Mistakes

1.  **Rendering hundreds of HTML Markers**: Creating a loop over a large coordinate list and instantiating `new maplibregl.Marker()` for each point. This will slow the page to a crawl. Always prefer WebGL circle/symbol layers for datasets larger than 100 features.
2.  **Hardcoding coordinates for Popups**: Passing raw event cursor pixels (`e.point`) to `popup.setLngLat()` instead of the geographic feature coordinates (`feature.geometry.coordinates`), causing popups to drift away from markers when the map is rotated or pitched.

---

### 10. Performance Tips

*   **Cluster caching**: In MapLibre, set `clusterMaxZoom` to a value that matches your dataset's maximum zoom. If your data is dense, set `clusterRadius` higher (e.g. 80px) to group more features on smaller screens.

---

### 11. Interview Questions

1.  **What is the performance benefit of WebGL circle layers over HTML DOM markers?**
    *   *Answer*: WebGL circle layers write point locations directly into the GPU's memory buffer (VBO) and render them in a single draw call. DOM markers append distinct absolute-positioned HTML elements to the page, forcing the browser's rendering thread to compute layout offsets and redraw elements individually on every camera movement, exhausting CPU cycles.
2.  **How do you determine if a clicked feature in a clustered layer is a cluster or an individual point?**
    *   *Answer*: In MapLibre, clustered features contain a boolean property `cluster` set to true. You evaluate this by calling `e.features[0].properties.cluster === true`. You can then read the cluster's unique ID and call `source.getClusterExpansionZoom(clusterId)` to find the next zoom level.

---

### 12. Principal Engineer Notes

At scale, point clustering is calculated **on the server** (pre-clustered using PostGIS database query partitions or tile index trees) rather than sending millions of raw nodes to the browser.
This ensures that the client only downloads small aggregated values, saving bandwidth and preventing client RAM leaks.

---

### 13. Homework

1.  **HTML Marker script**: Write a React effect that listens to `map.on('moveend')` and logs the count of features within the current viewport bounds.
2.  **Design layout**: Customize the CSS styles of a MapLibre popup to match a dark mode glassmorphic styling sheet.

---

### 14. Mini Project

Build a React component that displays a sidebar showing details of the current POI marker selected by the user on the map.
