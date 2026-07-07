# Phase 19: Offline Tile Caching Architectures
## Lesson 19.1: IndexedDB & Offline Tile Strategies

---

### 1. Concept

**Offline Map Caching** stores vector map tiles (`.mvt` / `.pbf` formats) on the client, allowing maps to render when network connections are unavailable. In WebGL mapping canvases, we implement caching by registering a custom protocol handler to intercept network requests, checking a local **IndexedDB** database cache before querying the network.

---

### 2. Architecture

The following diagram maps the client-side IndexedDB caching interceptor:

```
                            Maplibre Tile Request URL
                                       |
                                       v
                        [Custom Protocol Handler]
               /-----------------------+-----------------------\
              / (Cache Hit)                                     \ (Cache Miss)
             v                                                   v
      Serve ArrayBuffer                                   Fetch from Server
      directly from IndexedDB                            * Fetch HTTP tile
                                                         * Save to IndexedDB
                                                         * Return ArrayBuffer
```

---

### 3. Real World Example

In a **Remote Rescue Operations Portal**:
*   Emergency responders search for coordinates in remote, off-grid mountain areas without internet access.
*   **Without Offline Caching**: The map goes blank as soon as connection is lost, blocking rescue efforts.
*   **With Offline Caching**: Before entering the rescue zone, responders cache map tiles of the region. The map loads tiles directly from the client's IndexedDB cache offline, maintaining full map visibility.

---

### 4. How It Works

#### 1. Custom Protocol Registration
MapLibre GL supports custom protocol schemas (e.g. `martin://` instead of `http://`). We register a handler to intercept these requests:
```typescript
maplibregl.addProtocol('martin', async (params, abortController) => {
  const url = params.url.replace('martin://', 'http://');
  const cached = await getCachedTile(url);
  if (cached) return { data: cached }; // Cache hit!

  const res = await fetch(url, { signal: abortController.signal });
  const buffer = await res.arrayBuffer();
  await setCachedTile(url, buffer); // Cache update
  return { data: buffer };
});
```

#### 2. IndexedDB Storage
Vector tiles are stored as raw `ArrayBuffer` values mapped to their request URL keys inside an IndexedDB object store, providing fast read/write access.
