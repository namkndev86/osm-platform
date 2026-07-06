# Phase 1: Introduction to GIS
## Lesson 1.1: Coordinate Reference Systems (CRS) & Map Projections

---

### 1. Concept

At its core, **Geographic Information Systems (GIS)** is a framework for gathering, managing, and analyzing spatial data. The most fundamental challenge of GIS is translating positions on a three-dimensional, irregular, oblate spheroid (the Earth) onto a flat, two-dimensional coordinate plane (a map screen or paper).

This translation requires three primary components:
1.  **Ellipsoid**: A smooth mathematical approximation of the Earth's shape. The standard is **WGS 84** (World Geodetic System 1984), which approximates the Earth as an oblate spheroid with an equatorial radius (semi-major axis $a$) of $6,378,137.0$ meters, and a polar radius (semi-minor axis $b$) of $6,356,752.3142$ meters.
2.  **Geodetic Datum**: Translates the ellipsoid position relative to the Earth's center. WGS 84 is a global geocentric datum.
3.  **Coordinate Reference System (CRS)**: Defines the coordinate grid.
    *   **Geographic CRS**: Represents coordinates in angular degrees: Latitude (North/South, $\phi$, $[-90^\circ, 90^\circ]$) and Longitude (East/West, $\lambda$, $[-180^\circ, 180^\circ]$). The standard is **EPSG:4326** (based on WGS 84).
    *   **Projected CRS**: Translates angular coordinates onto a flat grid in linear units (meters, feet). The standard for web maps is **EPSG:3857** (Web Mercator / Spherical Mercator).

---

### 2. Architecture

The following diagram illustrates how raw physical features on the physical Earth are mapped onto a digital coordinates plane:

```
+-------------------------------------------------------------+
|                     Physical Earth (Geoid)                  |
+-------------------------------------------------------------+
                               |
                               |  [1. Spheroid Approximation]
                               v
+-------------------------------------------------------------+
|                     WGS 84 Ellipsoid                        |
+-------------------------------------------------------------+
                               |
                               |  [2. CRS Representation: EPSG:4326]
                               v
+-------------------------------------------------------------+
|              Geographic Coordinates (Lat, Lon in Degrees)   |
+-------------------------------------------------------------+
                               |
                               |  [3. Projection Equations]
                               v
+-------------------------------------------------------------+
|          Projected Coordinate System (EPSG:3857 in Meters)  |
+-------------------------------------------------------------+
                               |
                               |  [4. Screen Render Pipeline]
                               v
+-------------------------------------------------------------+
|                      Client Web UI Canvas                   |
+-------------------------------------------------------------+
```

---

### 3. Real World Example

Consider **Uber** or **Grab** tracking a vehicle.
1.  The driver's phone GPS receiver records coordinates in **EPSG:4326** (e.g., longitude: `106.660172`, latitude: `10.762622`).
2.  These coordinates are transmitted to the backend as raw telemetry.
3.  For display on a web map using MapLibre GL JS or Google Maps, the client library projects these angular coordinates into flat meters **EPSG:3857** (e.g., $x$: `11873367.65`, $y$: `1205662.33`) to correctly draw the vehicle marker over vector map tiles, which are also stored in Web Mercator slices.

---

### 4. Why It Exists

If you attempt to display geographic latitude/longitude values directly on a flat Cartesian grid without a projection:
*   Shapes distort severely, particularly far from the equator.
*   Distances are wrong. A degree of longitude at the equator is $\approx 111.3$ km, while at $60^\circ$ latitude it is $\approx 55.6$ km. Plotting them as if they are equal-length grid coordinates stretches the map horizontally as you move north/south.
*   Web Mercator (EPSG:3857) was introduced by Google Maps to simplify visual tiling. By mapping the Earth onto a square grid, it preserves angles (conformal projection), meaning streets cross at $90^\circ$ angles everywhere, which is critical for navigation.

---

### 5. How It Works

#### EPSG:4326 (WGS 84 Geographic)
*   **Units**: Angular degrees.
*   **Limits**: Longitude $[-180.0, 180.0]$, Latitude $[-90.0, 90.0]$.
*   **Use Case**: Safe data storage and GPS exchange.

#### EPSG:3857 (Web Mercator Projected)
*   **Units**: Planar meters.
*   **Limits**: Longitude $[-20,037,508.34, 20,037,508.34]$, Latitude limits are clamped to $[-85.05112878, 85.05112878]$ degrees to make the projected map shape exactly a square.
*   **Use Case**: Web map display and tile calculations.

#### Mathematics of the Projection

Let $R = 6,378,137.0$ meters (equatorial radius of Earth).
Given longitude $\lambda$ and latitude $\phi$ in radians:

$$\lambda_{\text{rad}} = \lambda_{\text{deg}} \cdot \frac{\pi}{180}, \quad \phi_{\text{rad}} = \phi_{\text{deg}} \cdot \frac{\pi}{180}$$

The projected Cartesian coordinate $(x, y)$ is calculated as:

$$x = R \cdot \lambda_{\text{rad}}$$

$$y = R \cdot \ln\left(\tan\left(\frac{\pi}{4} + \frac{\phi_{\text{rad}}}{2}\right)\right)$$

The inverse transformation (meters back to degrees) is:

$$\lambda_{\text{deg}} = \frac{x}{R} \cdot \frac{180}{\pi}$$

$$\phi_{\text{deg}} = \left(2 \cdot \arctan\left(e^{y/R}\right) - \frac{\pi}{2}\right) \cdot \frac{180}{\pi}$$

---

### 6. Code Example

The production implementation is written in TypeScript in our [`crs.ts`](file:///home/namnk/ws/github/osm-platform/packages/core-gis-math/src/crs.ts) module.

```typescript
const EARTH_RADIUS_WGS84 = 6378137.0;
const MAX_MERCATOR_LATITUDE = 85.05112877980659;

export function forwardMercator(lng: number, lat: number): { x: number; y: number } {
  if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
    throw new Error("Coordinates exceed geographic limits.");
  }
  
  // Clamp latitude to Mercator limits
  const clampedLat = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, lat));
  
  const x = EARTH_RADIUS_WGS84 * (lng * Math.PI / 180.0);
  
  const latRad = clampedLat * Math.PI / 180.0;
  const y = EARTH_RADIUS_WGS84 * Math.log(Math.tan(Math.PI / 4.0 + latRad / 2.0));
  
  return { x, y };
}
```

---

### 7. Folder Structure

In our enterprise layout, shared GIS math operations belong to their own packages, isolating them from server framework logic (such as NestJS dependency injection or HTTP controllers):

```
packages/
└── core-gis-math/
    ├── src/
    │   ├── crs.ts          # Forward/Inverse projections
    │   └── index.ts        # Entrypoint exports
    ├── tests/
    │   └── crs.test.ts     # Precision validations
    └── tsconfig.json
```

---

### 8. Best Practices

*   **Database Storage**: Always store geographic features (points, lines, polygons) using **EPSG:4326** coordinates in your database tables. Degrees are globally uniform and represent the true spatial record.
*   **Calculations**: For high-accuracy distance and area calculations, avoid EPSG:3857 because it severely distorts scale as latitude increases. Instead, use ellipsoidal formulas on EPSG:4326, or transform coordinates to a local UTM zone (Universal Transverse Mercator).
*   **Tile Boundaries**: When building tile indices, convert tile bounding boxes from EPSG:3857 coordinates back to EPSG:4326 for query operations against databases.

---

### 9. Common Mistakes

1.  **Coordinate Axis Ordering**: Mixing up Lon/Lat vs Lat/Lon.
    *   **GeoJSON, WKT (Well-Known Text), PostGIS, MapLibre**: Expect `[Longitude, Latitude]` (following Cartesian $X, Y$ ordering).
    *   **Leaflet, Google Maps API, Nominatim Search API**: Expect `[Latitude, Longitude]`.
    *   *Remedy*: Always document coordinate parameter arrays using TypeScript types like `Position = [longitude, latitude]`.
2.  **Euclidean Math on Lat/Lon**: Performing Euclidean distance equations (e.g. $\sqrt{\Delta x^2 + \Delta y^2}$) directly on degrees. This results in major distortion away from the equator.

---

### 10. Performance Tips

*   **Pre-computation**: If you have a read-heavy system displaying maps to millions of users, pre-calculate the Web Mercator meter values on your server or save them as dedicated projected geometry fields (`geometry(Point, 3857)`) alongside geographic geometry fields in PostGIS. This prevents repeated math calculations on every client request.

---

### 11. Interview Questions

1.  **Why can't you project the North Pole in Web Mercator (EPSG:3857)?**
    *   *Answer*: The projection equations involve taking the tangent of $\pi/4 + \phi/2$. At $90^\circ$ North ($\phi = \pi/2$ radians), the term is $\tan(\pi/2)$, which approaches infinity. The projection is thus mathematically undefined at the poles, and is typically clamped at $\approx 85.0511^\circ$ to maintain a square coordinates plane.
2.  **What is the difference between Geoid, Ellipsoid, and Datum?**
    *   *Answer*: The Geoid is the physical shape of equal gravity (measured sea levels), containing irregular bumps. The Ellipsoid is a clean mathematical approximation of the Earth. A Datum defines the link between the ellipsoid and the physical Earth (defining the coordinate center and alignment).

---

### 12. Principal Engineer Notes

#### Why large companies use specific systems:
*   **Uber** uses the **H3** spatial index (hexagonal hierarchical spatial index) for rides matching. Hexagons maintain uniform distances between adjacent cells, making demand density calculations much faster than raw projections.
*   **Mapbox** converts vector datasets into EPSG:3857 tiles at ingestion time. This means coordinate math is done once during map publishing, allowing edge CDNs to serve raw static binary vector tiles directly, keeping rendering latency under 50ms.

---

### 13. Homework

1.  **Manual Math validation**: Prove that at $\text{latitude} = 0.0$ and $\text{longitude} = 180.0$, the projected coordinate $x \approx 20,037,508.34$ meters. Write down each math step on paper or in code comments.
2.  **Edge-case Check**: Write a test verifying that latitudes approaching $90^\circ$ do not crash the engine but return bounded float results.

---

### 14. Mini Project

Build a simple command-line interface tool in TypeScript that:
1. Accepts a CSV file containing columns: `id`, `name`, `latitude`, `longitude`.
2. Validates coordinates.
3. Appends two columns `mercator_x` and `mercator_y` using your projection formula.
4. Outputs the projected coordinates as a new CSV.
