# Phase 20: 3D Visualization & Terrain Heights
## Lesson 20.1: 3D Building Extrusions & MapLibre Fill-Extrusion

---

### 1. Concept

**3D Building Extrusion** renders 3D building models dynamically on WebGL map canvases. The rendering engine reads flat building polygons from vector tiles, extracts height parameters from feature attributes, and extrudes them vertically using GPU shaders, providing a 3D perspective of urban environments.

---

### 2. Architecture

The following diagram maps the MapLibre 3D building extrusion layer:

```
        Flat Polygon Coordinates (2D)               WebGL 3D Extrusion Output
        
             +--------------+                       +--------------+  <-- Height: 15m
             |              |                      /|             /|
             |   Building   |        ===>         +-+------------+-+
             |              |                     | |  Building  | |
             +--------------+                     | +------------+-+
                                                  |/             |/
                                                  +--------------+  <-- Base: 0m
```

---

### 3. Real World Example

In a **Real Estate Mapping Application** (like Zillow or Redfin):
*   A buyer views a neighborhood to evaluate local properties.
*   **Without 3D Extrusions**: Flat 2D maps make it difficult to evaluate the heights of buildings and local views.
*   **With 3D Extrusions**: The map extrudes buildings in 3D. Toggling the 3D perspective tilts the map, displaying building heights and surrounding views clearly.

---

### 4. How It Works

#### 1. Fill-Extrusion Layer
MapLibre provides a native `fill-extrusion` layer type to render building polygon data in 3D:
```typescript
map.addLayer({
  id: 'buildings-3d',
  type: 'fill-extrusion',
  source: 'osm_buildings',
  'source-layer': 'osm_buildings',
  paint: {
    'fill-extrusion-color': '#1c1c24',
    'fill-extrusion-height': [
      'coalesce',
      ['to-number', ['get', 'height']],
      15 // Default height in meters if missing in OSM tags
    ],
    'fill-extrusion-base': 0,
    'fill-extrusion-opacity': 0.85
  }
});
```

#### 2. Camera Pitch Tilt
WebGL mapping uses **Pitch** (camera tilt angle relative to the map plane) and **Bearing** (camera rotation angle) to display building heights clearly:
```typescript
map.easeTo({
  pitch: 55,    // Tilt the camera by 55 degrees
  bearing: 25   // Rotate the camera by 25 degrees
});
```
This tilts the map view, revealing building heights.
