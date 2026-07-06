# ADR-0007: Frontend Framework & MapLibre Integration

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To build the user interface of our GIS platform, we need to choose:
1.  **Application Framework**: Next.js React framework versus client-only Vite React templates.
2.  **Map Rendering Engine**: Leaflet versus Mapbox GL JS versus MapLibre GL JS.
3.  **Aesthetics & Styling System**: TailwindCSS versus Vanilla CSS/CSS Modules.

---

## 2. Options Considered

### Option A: Leaflet
*   **Summary**: A mature, lightweight mapping library using HTML5 canvas/SVG elements.
*   **Pros**: Small bundle size; wide range of plugins.
*   **Cons**: Lacks native WebGL vector tile support. Rendering complex roads and thousands of building polygons causes DOM lag. Zooming and rotation are limited to 2D image distortions.

### Option B: Mapbox GL JS (v2+)
*   **Summary**: High-performance, WebGL-based vector mapping engine.
*   **Pros**: Rich documentation; supports 3D terrains, globes, and custom shader visualizer layers.
*   **Cons**: Proprietary licensing model. Requires paying per mapload using access tokens. Not suitable for fully open-source, self-hosted enterprise platforms.

### Option C: MapLibre GL JS (Selected)
*   **Summary**: Fully open-source (BSD 3-Clause) community-led fork of Mapbox GL JS (from v1.13).
*   **Pros**:
    *   **High Performance**: Renders vector layers inside a single WebGL context at 60 FPS.
    *   **Self-Hosted**: Requires no access tokens or cloud telemetry; connects directly to our local Martin tile server.
    *   **Open Standard**: Fully compatible with the Mapbox Style Specification JSON schema.
*   **Cons**: Does not have some proprietary Mapbox-specific additions (like Mapbox 3D Globe).

---

## 3. Decision

We chose **Option C (MapLibre GL JS)** combined with **Next.js (App Router)** and **Vanilla CSS Modules**:
1.  **Next.js App Router**: Provides modern layout routing, server-side pre-rendering, and robust module bundling.
2.  **MapLibre GL JS**: Renders our dynamic roads, buildings, and POI vector tiles directly on client GPUs using WebGL canvas, allowing real-time color theme swaps and zero-lag user navigation.
3.  **Vanilla CSS Modules**: We enforce rich dark mode aesthetics (glassmorphism UI overlays, blurred borders, vibrant colors) using standard CSS variables, preventing CSS-utility clutter.

---

## 4. UI Dashboard Topology

```
+---------------------------------------------------------------+
|                       Next.js Layout                          |
|  +---------------------------------------------------------+  |
|  |                 WebGL Map Canvas (MapLibre)             |  |
|  |  +---------------------+                                |  |
|  |  |  Glassmorphic Panel | <- Layer toggles, stats        |  |
|  |  +---------------------+                                |  |
|  |                                                         |  |
|  |  +--------------------+                                 |  |
|  |  |  Drawing Toolbar   | <- Edit, draw lines/polygons    |  |
|  |  +--------------------+                                 |  |
|  |                                                         |  |
|  +---------------------------------------------------------+  |
+---------------------------------------------------------------+
```

---

## 5. Security & Verification Impact

*   **Security**: Since MapLibre runs entirely in client-side memory, it performs no tracking or external API hits. No API keys are leaked in client bundles.
*   **Verification**: We execute static compilation build checks (`next build`) to verify that the TypeScript declarations are correct and that the app builds successfully.
