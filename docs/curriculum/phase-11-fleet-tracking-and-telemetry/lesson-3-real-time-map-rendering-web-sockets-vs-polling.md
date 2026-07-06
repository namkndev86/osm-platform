# Phase 11: Fleet Tracking & Telemetry
## Lesson 11.3: Real-Time Map Rendering (WebSockets vs Polling)

---

### 1. Concept

**Real-Time Map Rendering** displays moving vehicles on a map canvas as GPS telemetry updates are received. To achieve smooth animations and prevent system bottlenecks, developers must choose the correct data synchronization protocol (**WebSockets**, **SSE (Server-Sent Events)**, or **Short Polling**) and optimize WebGL canvas updates.

---

### 2. Architecture

The following diagram maps the structural differences between WebSockets and Short Polling data flows:

```
    [1. Short Polling: Request/Response Cycle]         [2. WebSockets: Persistent Bi-directional Tunnel]
    
        Client Map               Next.js Server            Client Map               Next.js Server
            |                           |                      |                           |
            |---(GET /api/telemetry)--->|                      |====(Persistent Socket)====|
            |<------(JSON Array)--------|                      |                           |
            |                           |                      |   (Push Telemetry)        |
           (Wait 2 seconds)             |                      |<--(JSON coordinate stream)|
            |                           |                      |                           |
```

---

### 3. Real World Example

In a **Ride-Hailing Client Map** (like Uber or Grab):
*   **WebSockets**: The passenger watches the driver's car icon slide smoothly along streets in real-time. Coordinate pings are pushed down the open socket connection every second, and the client maps interpolates coordinate transitions.
*   **Short Polling**: A dispatcher dashboard tracks 500 trucks. The dashboard polls the active locations endpoint every 10 seconds. Since macro status checks do not require sub-second frame updates, polling prevents server socket exhaustion.

---

### 4. Why It Exists

*   **Socket exhaustion boundaries**: Maintaining 100,000 concurrent open WebSocket connections uses massive server memory and requires specialized message brokers (like Redis Pub/Sub). Polling requests hit server endpoints and disconnect instantly, allowing standard HTTP load balancers to scale easily.
*   **WebGL Layer Updates**: Rendering markers as standard HTML DOM elements lags when tracking over 500 elements. MapLibre renders coordinates using GPU WebGL layers, allowing it to animate thousands of pins at 60 FPS.

---

### 5. How It Works

#### 1. HTTP Short Polling
Client issues an HTTP GET query at a regular interval (e.g. `setInterval` every 2 seconds).
*   *Pros*: Standard HTTP, easily cached, failsafe (if a request fails, the next interval recovers).
*   *Cons*: Network overhead (HTTP handshake headers are sent on every poll).

#### 2. Server-Sent Events (SSE)
A persistent HTTP connection where the server pushes updates one-way to the client using the `text/event-stream` format.
*   *Pros*: Standard HTTP protocols, built-in reconnect handlers, low network overhead.
*   *Cons*: Single-direction only (client cannot push messages up).

#### 3. WebSockets
A full-duplex TCP tunnel established via an initial HTTP handshake.
*   *Pros*: Bi-directional, sub-millisecond updates, zero HTTP header overhead after tunnel creation.
*   *Cons*: Hard to scale, requires custom fallback layers for bad connections.

---

### 6. Code Example

Our telemetry client-side integration uses polling to update MapLibre sources dynamically in [`MapContainer.tsx`](file:///home/namnk/ws/github/osm-platform/packages/frontend/src/components/MapContainer.tsx).

Here is the TypeScript implementation of a dynamic GeoJSON source update block to render real-time positions on MapLibre:

```typescript
import maplibregl from 'maplibre-gl';

export function updateTelemetryLayer(
  map: maplibregl.Map,
  sourceId: string,
  vehicles: { vehicle_id: string; snapped_lon: number; snapped_lat: number; road_name: string }[]
) {
  const source = map.getSource(sourceId) as maplibregl.GeoJSONSource;
  if (!source) return;

  // Format active vehicle coordinate list as a GeoJSON FeatureCollection
  const geojson: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: vehicles.map((v) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [v.snapped_lon, v.snapped_lat]
      },
      properties: {
        id: v.vehicle_id,
        road_name: v.road_name
      }
    }))
  };

  // Push new coordinate sets to the WebGL source
  // WebGL shaders will redraw point positions instantly in the next frame
  source.setData(geojson);
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── components/
            └── MapContainer.tsx # Implements map update polling intervals
```

---

### 8. Best Practices

*   **Coordinate Interpolation**: Do not jump the marker coordinate instantly between pings. Use a client-side animation loop (`requestAnimationFrame`) to smoothly slide the marker position along the vector path over the 2-second interval, creating a smooth visual experience.
*   **Scale using SSE first**: If you need real-time push streams but don't need the client to write back to the socket, use Server-Sent Events (SSE). It runs on standard port 80/443 and bypasses corporate firewall blocks that frequently kill WebSockets.

---

### 9. Common Mistakes

1.  **Overwriting Map Layers continuously**: Re-running `map.addLayer()` on every telemetry ping. This re-compiles WebGL shaders, causing severe visual lagging and map crashes. Always initialize the layer **once**, and update its coordinates using `source.setData()`.
2.  **Omitting cleanups**: Forgetting to call `clearInterval()` or disconnect the socket when the React map component unmounts, creating memory leaks in SPA routing portals.

---

### 10. Performance Tips

*   **Coordinate Jitter Threshold**: Avoid updating the GeoJSON source if the coordinates delta is less than a small threshold (e.g. `delta < 0.00001` degrees). This prevents redrawing markers when vehicles are stationary.

---

### 11. Interview Questions

1.  **Why is updating a GeoJSON source using source.setData faster than re-creating HTML marker components?**
    *   *Answer*: HTML markers are DOM elements. Modifying hundreds of DOM markers forces the browser to recalculate layouts and repaint the page, which consumes CPU resources. `source.setData` updates a float array buffer in GPU memory directly. MapLibre redraws the points using WebGL shaders in a single render pass, maintaining a smooth 60 FPS.
2.  **Under what conditions is HTTP polling preferred over WebSockets for fleet dashboards?**
    *   *Answer*: Short polling is preferred when scaling dashboards to support thousands of dispatcher clients monitoring large numbers of assets at low frequencies (e.g., status updates every 10-30 seconds). WebSockets consume persistent TCP ports and server memory for each open connection. Short polling requests close immediately, allowing Nginx load balancers to scale connections easily.

---

### 12. Principal Engineer Notes

At global fleet scale (like **Uber Fleet Dashboard**), coordinates are updated using **binary coordinate packs**.
Telemetry data is serialized using Protocol Buffers (`Protobuf`) rather than verbose JSON, reducing message sizes. Web clients decompress these binary coordinate arrays in a background Web Worker before updating MapLibre sources, keeping the UI main thread responsive.

---

### 13. Homework

1.  **Interpolation logic**: Write a helper function that interpolates coordinates between `StartPoint` and `EndPoint` over a set duration.
2.  **API sizing**: Estimate the bandwidth reduction achieved by switching a telemetry channel from JSON (`{ "vehicle_id": "truck", "lon": 9.52, "lat": 47.16 }`) to Protobuf binary packets.

---

### 14. Mini Project

Build a React mapping dashboard that connects to `/api/telemetry` using an interval poll loop and animates a custom vehicle pin along streets.
