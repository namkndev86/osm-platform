# Phase 6: Map Rendering
## Lesson 6.3: Client Map Interaction & Geometry Drawing Tools

---

### 1. Concept

GIS platforms require users to interact with map elements and draw new shapes directly on the screen (such as plotting route waypoints, tracing boundaries, or defining geofences).
This interaction is managed using a **Drawing State Machine** built on top of MapLibre canvas event listeners. It captures cursor movement, stores coordinate vertex lists, renders shape previews in real-time, and packages them as standard GeoJSON objects.

---

### 2. Architecture

The following diagram maps the drawing event cycle inside our React/MapLibre client application:

```
                          User Canvas Interaction (Click)
                                        |
                 /---------------------------------------------\
                /                                               \
         [Drawing Mode]                                   [Normal Mode]
               |                                                 |
               v                                                 v
  Capture coord vertex lat/lon                      Identify clicked vector element
               |                                                 |
               v                                                 v
  Push to temporary active state                    Query properties, display popup
               |                                                 |
               v                                                 v
  Render preview layer in WebGL                     Trigger highlight style update
```

---

### 3. Real World Example

In a **Geofence Management** or **Delivery Dispatch** app:
1.  A dispatch manager selects the "Geofence Tool" and clicks on the map to trace the boundaries of a new delivery zone.
2.  Each click adds a vertex, rendering a preview polygon with dashed borders.
3.  Double-clicking closes the shape, saves the final coordinates as a polygon, and inserts it into our PostGIS `geofences` table via our backend database client.

---

### 4. Why It Exists

*   **GeoJSON Standardization**: Geometry data must be structured in standard RFC 7946 GeoJSON formats to ensure compatibility with backend spatial systems (like PostGIS `ST_GeomFromGeoJSON`).
*   **Decoupled Rendering**: MapLibre doesn't allow direct manipulation of DOM nodes on the canvas. To draw a shape, we must write coordinates to a standard React array state, which updates a GeoJSON Source on the canvas, keeping the view in sync with the application state.

---

### 5. How It Works

#### The Drawing State Machine
We define the editing state inside our React component:
1.  **`DrawingMode`**: Can be `none`, `point`, `line`, or `polygon`.
2.  **`drawnFeatures`**: Collection of completed spatial elements.
3.  **`currentCoords`**: Bounded array of clicked coordinates for the active shape.

#### Event Mapping sequence
*   `click`: Captures `e.lngLat` and appends it to `currentCoords`. If drawing a `Point`, it immediately saves and exits.
*   `mousemove`: Updates the position of the final preview vertex based on the mouse pointer location, drawing a temporary rubber-band line.
*   `dblclick`: Closes the shape (connecting the last coordinate to the first index if drawing a polygon) and commits the feature.

---

### 6. Code Example

The drawing state machine and canvas mouse controllers are implemented in our [`MapContainer.tsx`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/components/MapContainer.tsx) component.

Here is a simplified code example showing how to structure a GeoJSON Feature Collection in React:

```typescript
import { useState } from 'react';

export interface GeoJSONFeature {
  type: 'Feature';
  geometry: {
    type: 'Point' | 'LineString' | 'Polygon';
    coordinates: any;
  };
  properties: Record<string, any>;
}

// React handler pushing coordinates dynamically
export function useDrawingManager() {
  const [features, setFeatures] = useState<GeoJSONFeature[]>([]);

  const addPoint = (lng: number, lat: number) => {
    const pointFeature: GeoJSONFeature = {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [lng, lat]
      },
      properties: { created_at: new Date().toISOString() }
    };
    setFeatures((prev) => [...prev, pointFeature]);
  };

  return { features, addPoint };
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── components/
            ├── MapContainer.tsx    # Renders canvas, maps drawing events
            └── DrawingControls.tsx # Sidebar menu and mode selector
```

---

### 8. Best Practices

*   **Disable Default Double-Click Zoom**: MapLibre zooms in when double-clicked. When drawing, prevent this behavior by calling `e.preventDefault()` inside your double-click listener.
*   **Coordinate Winding Order**: GeoJSON polygons must follow the **Right-Hand Rule** (outer ring coordinates must run counter-clockwise, and inner holes clockwise). Keep this in mind when passing coordinates to backend database decoders.
*   **Visual Feedback**: Render small anchor circles at each clicked vertex during drawing so users see where corners are placed.

---

### 9. Common Mistakes

1.  **Attempting to edit state directly inside MapLibre callbacks**: Modifying `currentCoords` using direct mutations like `push()` instead of React state updates or React ref buffers. This causes React rendering ticks to lose sync with canvas redraws.
2.  **Not closing Polygons**: Forgetting that a GeoJSON Polygon's coordinate array must have the first and last coordinate vertex match exactly (`coords[0] == coords[coords.length - 1]`). Omitting this causes SQL parsing failures in PostGIS.

---

### 10. Performance Tips

*   **Separate Sources**: Keep the preview source (`drawing-preview`) separate from the main source (`drawn-geometries`). Since the preview updates on every `mousemove`, separating them ensures that we only re-calculate coordinates for the active shape, keeping redraws fast.

---

### 11. Interview Questions

1.  **Why must a GeoJSON Polygon array contain nested arrays of coordinates?**
    *   *Answer*: The first nested array represents the outer boundary ring of the polygon. Subsequent nested arrays represent inner rings (holes or courtyards) carved out of the outer polygon shape.
2.  **How do you prevent the map from zooming when double-clicking to finish drawing?**
    *   *Answer*: In MapLibre, listen to the `dblclick` event on the map instance, and call `e.preventDefault()`. This blocks MapLibre's default double-click handler (which is map zoom) from executing, while allowing custom code to run.

---

### 12. Principal Engineer Notes

For enterprise editor suites (like **OpenStreetMap iD Editor**), drawing tools must support **Snapping** (automatically snapping the cursor coordinates to existing road lines or building corners).
This is achieved by running index queries (like R-Trees) in web workers, checking if the cursor is within $N$ pixels of any active line segments, and adjusting coordinates before saving.

---

### 13. Homework

1.  **Code Enhancement**: Modify `MapContainer.tsx` to display a cursor coordinate tooltip showing latitude and longitude in real-time as the cursor moves across the map.
2.  **Coordinate calculation**: Write a function that calculates the total length of a drawn LineString in kilometers using the Haversine equation.

---

### 14. Mini Project

Create a drawing dashboard that allows users to name and add custom tag key-values to their drawn shapes before saving them to a JSON database.
