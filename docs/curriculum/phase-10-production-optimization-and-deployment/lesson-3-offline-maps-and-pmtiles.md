# Phase 10: System Optimization & Caching
## Lesson 10.3: Offline Maps & PMTiles (Static Archives)

---

### 1. Concept

**Offline Maps** allow spatial applications to render vector maps without an active internet connection or a running database server. Historically, offline tiles were stored in **MBTiles** archives (SQLite databases). However, MBTiles requires a running backend server to read the SQLite file and expose an API.

Modern GIS engineering uses **PMTiles** (Pyramid Map Tiles), a single-file archive format that uses **HTTP Range Requests** to fetch specific tile bytes directly from object storage (like AWS S3), enabling serverless maps.

---

### 2. Architecture

The following diagram compares the server hosting pipelines of MBTiles and PMTiles:

```
    [1. MBTiles: Server-Required Pipeline]          [2. PMTiles: Serverless Storage Pipeline]
    
        Client Web Map                                      Client Web Map (PMTiles JS SDK)
              |                                                           |
              v (HTTP GET /tile/z/x/y)                                    v (HTTP Range Request: bytes=2048-4096)
     [TileServer GL / Node]                                        [Cloud Object Storage (S3 / CDN)]
              |                                                           |
              v (SQLite query read)                                       v (Reads byte block directly)
       [MBTiles File]                                              [PMTiles File]
```

---

### 3. Real World Example

In an **In-Vehicle Delivery Navigation App** or a **Drone Ground Station**:
*   The system must load map screens when traveling through areas with poor cellular coverage.
*   **With PMTiles**: The entire regional map is compiled into a single `region.pmtiles` file (e.g. 50MB for Liechtenstein) and saved locally on the tablet or drone controller device memory. The mapping library reads tile bytes from the local file without running a server or database container.

---

### 4. Why It Exists

*   **SQLite overhead**: Hosting MBTiles requires a server executing SQLite queries. SQLite files cannot be hosted directly in browser caches or simple static S3 buckets without server adapters.
*   **Serverless Scaling**: PMTiles files can be uploaded to standard cloud storage (like AWS S3 or Backblaze B2) and fronted by a CDN. The CDN resolves tile searches using range queries, keeping map server costs close to $0.

---

### 5. How It Works

#### Pyramid Map Tiles (PMTiles) Specification
A PMTiles file is divided into three key blocks:
1.  **Header**: Contains magic bytes, version metadata, bounds, min/max zoom, offsets to directories, and compression type.
2.  **Metadata**: JSON metadata detailing vector layer fields, attributes, and styles.
3.  **Directory**: A lookup table mapping `(z, x, y)` coordinates to exact byte offsets and lengths within the tile data block.
4.  **Tile Data**: Contiguous binary protobuf bytes representing MVTs.

#### HTTP Range Requests
When the client map pans to zoom 14 `(8640, 5780)`:
1.  The client reads the PMTiles directory offset.
2.  It sends an HTTP `Range: bytes=directory_offset-directory_length` query to fetch the lookup table.
3.  It finds the entry for `(14, 8640, 5780)`, which details `offset=1024500, length=4500`.
4.  It sends an HTTP `Range: bytes=1024500-1029000` request to download only the tile's protobuf bytes, avoiding downloading the rest of the file.

---

### 6. Code Example

Here is a typical JavaScript configuration block for loading a local `.pmtiles` file inside a Next.js MapLibre client:

```typescript
import maplibregl from 'maplibre-gl';
import { Protocol } from 'pmtiles';

export function initializeOfflineMap(containerId: string, pmtilesUrl: string) {
  // 1. Register the PMTiles Protocol with MapLibre
  const p = new Protocol();
  maplibregl.addProtocol('pmtiles', p.tile);

  // 2. Initialize the map pointing to the pmtiles schema URI
  const map = new maplibregl.Map({
    container: containerId,
    // style JSON referencing the pmtiles protocol sources
    style: {
      version: 8,
      sources: {
        offline_pois: {
          type: 'vector',
          url: `pmtiles://${pmtilesUrl}`, // e.g. pmtiles://http://localhost/liechtenstein.pmtiles
        }
      },
      layers: [
        {
          id: 'pois-layer',
          type: 'circle',
          source: 'offline_pois',
          'source-layer': 'pois',
          paint: {
            'circle-radius': 6,
            'circle-color': '#c084fc'
          }
        }
      ]
    },
    center: [9.52, 47.16],
    zoom: 12
  });

  return map;
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── public/
        └── style.json       # MapLibre style JSON sheets
```

---

### 8. Best Practices

*   **Pre-compression**: Always compile PMTiles using Brotli or Gzip compression options inside the packaging CLI. This reduces the final file size and ensures range requests download compressed bytes, preserving bandwidth.
*   **CORS Settings**: When hosting `.pmtiles` on Amazon S3 or Google Cloud Storage, ensure that your bucket configuration allows the `GET`, `HEAD`, and `OPTIONS` CORS methods and exposes the `Content-Length` and `Content-Range` headers.

---

### 9. Common Mistakes

1.  **Omitting CORS headers**: Forgetting to expose the `Content-Range` header in your cloud bucket. The browser will block the Range requests, causing MapLibre to throw errors and fail to load tiles.
2.  **Downloading the whole file**: Pointing a mapping client to a PMTiles URL without registering the MapLibre PMTiles protocol client library first. The browser will attempt to download the entire multi-gigabyte file instead of querying range bytes.

---

### 10. Performance Tips

*   **Generate PMTiles using Tippecanoe**: tippecanoe is a command-line tool that compiles GeoJSON datasets into vector tile pyramids. Use Tippecanoe with the `-p` parameter to output `.pmtiles` files directly:
    `tippecanoe -zg -o region.pmtiles --projection=EPSG:4326 input.geojson`

---

### 11. Interview Questions

1.  **What is the primary architectural advantage of PMTiles over MBTiles for cloud hosting?**
    *   *Answer*: MBTiles is a SQLite database, which requires a running backend server process (like Node.js or C++) to receive HTTP requests, execute SQL queries to retrieve tile records, and send them back. PMTiles is a single file structured to support HTTP Range Requests. It can be hosted directly on static cloud storage (like AWS S3) with zero running server compute costs, scaling to handle traffic spikes.
2.  **How do HTTP Range Requests work in the context of PMTiles tile rendering?**
    *   *Answer*: The PMTiles client SDK reads the directory block at the end/start of the file using a byte-range request. When MapLibre requests a tile `(z, x, y)`, the PMTiles SDK searches the directory metadata to find the exact starting byte index and length of the target tile. It then issues a targeted HTTP GET request with a `Range: bytes=start-end` header, fetching only the required tile protobuf segment.

---

### 12. Principal Engineer Notes

For intranet deployments (such as **military navigation grids** or **maritime dashboards**), PMTiles files are embedded directly on local device storage.
The PMTiles client SDK is configured with a custom fetch handler that queries the local filesystem, bypassing HTTP requests entirely, creating completely offline GIS experiences.

---

### 13. Homework

1.  **Range calculations**: Walk through the byte offset directories of a mock PMTiles header.
2.  **CORS policy**: Write a JSON AWS S3 bucket CORS policy that exposes the `Content-Range` and `Accept-Ranges` headers.

---

### 14. Mini Project

Use Tippecanoe to convert your drawn geofences GeoJSON file into a static `.pmtiles` archive and load it onto a static HTML page using MapLibre GL JS.
