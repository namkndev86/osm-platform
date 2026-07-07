# Phase 17: Spatial Database Security & GDPR
## Lesson 17.1: Row-Level Security in Spatial Databases

---

### 1. Concept

**Row-Level Security (RLS)** restricts which records a database user can select, insert, or update based on session security parameters. In GIS applications, RLS restricts access to telemetry logs to authorized drivers or vehicles, preventing unauthorized tracking access.

---

### 2. Architecture

The following diagram maps the RLS filter logic:

```
                            Client SQL Request Query
                                       |
                                       v
                     [Verify Row-Level Security Policy]
             * Checks current_setting('osm_platform.current_vehicle_id')
                                       |
                     /-----------------+-----------------\
                    /                                     \
             (Matches owner)                         (Mismatch)
                    |                                     |
                    v                                     v
             Return records                           Return empty
```

---

### 3. Real World Example

In a **Fleet Logistics Platform** (like FedEx or DHL):
*   Contracted delivery partners stream tracking logs to a shared `osm_telemetry` table.
*   **Without RLS**: A driver can access the coordinates of other vehicles in the database.
*   **With RLS**: RLS policies restrict queries to rows matching the caller's driver ID. Unauthorized queries yield empty arrays, safeguarding tracking privacy.

---

### 4. How It Works

#### 1. Enable RLS
`ALTER TABLE osm_telemetry ENABLE ROW LEVEL SECURITY;`

#### 2. Create Select Policies
Define query conditions matching current session values:
```sql
CREATE POLICY telemetry_vehicle_isolation ON osm_telemetry
  FOR ALL
  TO public
  USING (vehicle_id = current_setting('osm_platform.current_vehicle_id', true));
```

#### 3. Coordinate Obfuscation (`ST_SnapToGrid`)
To protect user drop-off privacy, truncate GPS coordinate precision near residential areas using a regular snap grid:
```sql
CREATE OR REPLACE FUNCTION obfuscate_coordinate(geom geometry, grid_size double precision)
RETURNS geometry AS $$
  -- Snap coordinate vertices to a grid (e.g. 0.0001 represents ~11m)
  SELECT ST_SnapToGrid(geom, grid_size);
$$ LANGUAGE sql;
```

---

### 5. Best Practices

*   **Avoid RLS for read-heavy vector maps**: RLS evaluations can add latency. For public tiles (e.g. general basemaps), serve cached pre-computed layers. Use RLS only for sensitive tracking layers.
*   **Secure session variables**: Set session context variables in the database transaction immediately after acquiring connection pools.
