# ADR-0018: Row-Level Security & Coordinate Anonymization

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

GDPR and spatial privacy regulations require safeguarding telemetry coordinate logs. Drivers/vehicles must not see unauthorized telemetry feeds, and coordinates should be anonymizable near residential drop-offs. We must decide:
1.  **Access Control**: Database-level filtering checks.
2.  **Location Obfuscation**: Methods to mask absolute coordinates.

---

## 2. Decision

We chose:
1.  **Row-Level Security (RLS)**: Enforce RLS on `osm_telemetry` using tenant IDs parsed from connection context signatures.
2.  **Spatial Snap Obfuscation**: Use a PostGIS utility `ST_SnapToGrid(geom, 0.0001)` to truncate precision to $\approx 11$ meters around drop-off safety zones, preventing high-accuracy residential footprint logging.
