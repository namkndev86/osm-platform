# Phase 5: Tile Server
## Lesson 5.1: Spatial Tile Formats (Raster vs Vector & MBTiles vs PMTiles)

---

### 1. Concept

Map tiles are the core delivery format for modern web mapping. Because rendering the entire global dataset as a single contiguous geometry is computationally impossible, maps are divided into a grid pyramid of small square images or binary chunks called **Tiles** (usually $256 \times 256$ pixels for raster, or $4096 \times 4096$ coordinate units for vector).

This lesson explores:
1.  **Raster Tiles (PNG/JPG)** versus **Vector Tiles (MVT)**.
2.  Static tile databases: **MBTiles** (SQLite) versus **PMTiles** (Cloud-Native single-file).

---

### 2. Architecture

The following diagram maps the structural tile pyramid across zoom levels:

```
                  Zoom Level 0: 1 Tile (Entire Earth)
                          +---------------+
                          |     0/0/0     |
                          +---------------+
                         /        |        \
                        /         |         \
   Zoom Level 1: 4 Tiles (Quadrants)
             +---------------+   +---------------+
             |     1/0/0     |   |     1/1/0     |
             +---------------+   +---------------+
             |     1/0/1     |   |     1/1/1     |
             +---------------+   +---------------+
```

At each zoom level $Z$, the number of tiles is $2^Z \times 2^Z$. At zoom level 14, the Earth is split into $268,435,456$ tiles.

---

### 3. Real World Example

Consider **Google Maps** versus **Mapbox GL** / **MapLibre**:
*   **Legacy Google Maps (Raster)**: The server pre-renders street grids as PNG images. The client browser loads these images. Labels are burned into the image, meaning they cannot be rotated or translated dynamically.
*   **Modern Mapbox/MapLibre (Vector)**: The server sends binary protocol buffers containing the raw coordinates of streets and buildings. The client's GPU draws the lines on canvas. If you rotate the map, the street labels remain upright because they are drawn dynamically in real-time by the browser.

---

### 4. Why It Exists

*   **Bandwidth Conservation**: Loading only the tiles covering the active viewport prevents downloading global coordinates.
*   **Client GPU Power**: Vector tiles shift styling computation (colors, fonts, line widths) to the client's GPU, saving massive server hosting costs.
*   **Cloud Native Storage**: PMTiles allows hosting global tilesets on static object storage (like AWS S3 or MinIO) without running any active tile server application container, cutting operational overhead.

---

### 5. How It Works

#### Raster Tiles versus Vector Tiles

| Specification | Raster Tiles (PNG/JPG) | Vector Tiles (MVT) |
| :--- | :--- | :--- |
| **Content** | Static painted pixels | Raw geometric coordinates (Protobuf) |
| **Styling Location** | Server (baked into image) | Client (Style JSON parsed in WebGL) |
| **Tile Size** | Large ($15\text{KB} - 50\text{KB}$ per tile) | Small ($1\text{KB} - 10\text{KB}$ per tile) |
| **Interactive Features**| None (flat image) | Full (click, hover, select individual vectors) |
| **Zooming Behavior** | Step-based pixelation | Continuous smooth vector resizing |

#### MBTiles vs. PMTiles (Static Packaging)

1.  **MBTiles**: A standard SQLite database containing a table `tiles` with columns `zoom_level`, `tile_column`, `tile_row`, and `tile_data` (BLOB).
    *   *Constraint*: To serve MBTiles, you must run a server (like TileServer GL) containing SQLite drivers to execute database queries for every HTTP request.
2.  **PMTiles**: A single-file archive format containing a header, directory blocks, and raw compressed tiles.
    *   *Architecture*: It uses **HTTP Range Requests** (`Range: bytes=100-200`). The client first reads the PMTiles header/directory to find byte offsets, then fetches only the exact bytes containing the requested tile directly from S3/MinIO.

---

### 6. Code Example

Here is a TypeScript implementation of slippy map tile conversion math (translating coordinates to $Z/X/Y$ tile indices):

```typescript
export interface TileIndex {
  z: number;
  x: number;
  y: number;
}

/**
 * Converts a WGS-84 coordinate (Lat/Lon) to Slippy Map Tile grid indices.
 *
 * @param lon Longitude in degrees
 * @param lat Latitude in degrees
 * @param zoom Target zoom level
 */
export function latLonToTile(lon: number, lat: number, zoom: number): TileIndex {
  const latRad = lat * Math.PI / 180.0;
  const n = Math.pow(2.0, zoom);
  
  const x = Math.floor(((lon + 180.0) / 360.0) * n);
  const y = Math.floor(
    (1.0 - Math.log(Math.tan(latRad) + 1.0 / Math.cos(latRad)) / Math.PI) * (n / 2.0)
  );
  
  return { z: zoom, x, y };
}
```

---

### 7. Folder Structure

We organize tile packaging and processing utilities under our database infrastructure packages:

```
packages/
└── database/
    ├── verify-tiles.sh       # Integration test script for MVTs
    └── docker-compose.yml    # Runs Martin Tile Server
```

---

### 8. Best Practices

*   **Tile Gzip Compression**: Always compress vector tiles using Gzip. MVTs are binary buffers that compress by 50-80%, reducing network transit times.
*   **Coordinate Clipping**: When generating vector tiles, always clip geometries at the tile boundary (with a small buffer margin, e.g. 64 pixels) to prevent the client from drawing features that are far outside the active viewport.
*   **Cache Headers**: Map tiles are highly static. Always configure your tile server or CDN to return strong caching headers (`Cache-Control: public, max-age=31536000`).

---

### 9. Common Mistakes

1.  **Mismatched Y-Axis Direction**: The Slippy Map standard ($Z/X/Y$) has the $Y$-origin at the top-left (North). The TMS standard has the $Y$-origin at the bottom-left (South). Mixing them up flips your map upside down.
    *   *Fix*: Convert TMS $Y$ coordinate using $Y_{\text{slippy}} = 2^{\text{zoom}} - 1 - Y_{\text{tms}}$.
2.  **Overzooming without simplification**: Serving complex polygons (like country borders) at zoom level 2. The tile will contain millions of vertices, crashing the client's browser. Always simplify geometries based on zoom levels using `ST_Simplify`.

---

### 10. Performance Tips

*   **HTTP Range Request Caching**: When serving PMTiles, configure your CDN (Cloudflare, CloudFront) to cache Range Requests. This ensures that subsequent catalog queries or index lookups are answered from the edge CDN rather than hitting your MinIO/S3 buckets.

---

### 11. Interview Questions

1.  **Explain the difference between Slippy Map and TMS tile index coordinates.**
    *   *Answer*: Slippy Map tile indexing (Google Maps standard) has the origin $(0,0)$ at the top-left (Northwest corner of the map) and the $Y$-index increases as you go South. TMS (Tile Map Service) has the origin $(0,0)$ at the bottom-left (Southwest corner) and the $Y$-index increases as you go North.
2.  **How does PMTiles eliminate the need for a running tile server container?**
    *   *Answer*: PMTiles stores directories and tiles in a single file with fixed index offsets. Modern browsers or CDN edge workers read the PMTiles header, identify the byte offset of the target tile, and send a standard HTTP `Range` request to static object storage. The storage bucket returns only that byte block, removing the need for database queries or server processes.

---

### 12. Principal Engineer Notes

#### Tile Ingestion at Scale:
*   **OpenMapTiles** and **Mapbox** pre-generate vector tiles for static basemaps up to zoom 14 and store them as PMTiles/MBTiles.
*   For zoom levels 15+, client maps use **Overzooming**: MapLibre GL JS loads the zoom 14 tile and performs vector interpolation to zoom in further, preventing the need to pre-generate and store trillions of tiny detailed tiles for zoom levels 15-20, saving Terabytes of storage.

---

### 13. Homework

1.  **Index Math**: Compute the tile index $(Z/X/Y)$ for coordinates $\text{lat} = 10.7626$, $\text{lon} = 106.6601$ (Ho Chi Minh City) at zoom level 12.
2.  **PMTiles analysis**: Read the PMTiles specification (on GitHub/protomaps) and write a short summary of how directory blocks are compressed.

---

### 14. Mini Project

Write a node script that converts a bounding box $[minLon, minLat, maxLon, maxLat]$ at zoom level 14 into a list of all intersecting $X/Y$ tile coordinates.
