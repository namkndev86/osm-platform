# ADR-0012: Real-Time Telemetry & Geofence Alerting

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To build Fleet Tracking, Last-Mile Delivery, and Smart City management platforms, we must track vehicles dynamically and trigger alerts when they cross drawn geofence borders. We need to decide:
1.  **GPS Snapping**: How raw, drifting GPS coordinate signals are snapped to actual road network segments.
2.  **Geofence Event Detection**: How entering and exiting triggers are calculated on pings.
3.  **Real-Time Data Sync**: The synchronization protocol between tracking simulators, server API routing, and web browser maps.

---

## 2. Options Considered

### Option A: Kafka Streams telemetry pipeline
*   **Summary**: Spin up Kafka, send GPS messages to a `telemetry-pings` topic, consume it in a separate NestJS service, process geofencing inside Kafka Streams, and write updates to DB.
*   **Pros**: Highly scalable (handles millions of coordinate streams).
*   **Cons**: Massive infrastructure footprint for Region extracts. Adds Kafka brokers, ZooKeeper, and schema registry container overhead.

### Option B: HTTP REST Ingest + In-Memory state sync + KNN Snapping (Selected)
*   **Summary**: Vehicles POST coordinates to a Serverless endpoint, snapping uses PostGIS KNN operators, geofence enter/exit transitions are checked against in-memory state registers, and client maps poll active locations.
*   **Pros**:
    *   **Sub-millisecond containment resolution**: KNN database index walks resolve nearest road segments and geofence overlays in microseconds.
    *   **Simple state tracking**: Server checks current containment against the vehicle's last recorded geofence list in memory, detecting crosses.
    *   **Lightweight**: Relies on Next.js routes and the existing PostGIS database container, requiring zero extra orchestrations.
*   **Cons**: In-memory state clears on server restarts (production setups scale this state using Redis).

---

## 3. Decision

We chose **Option B**. It provides a working, lightweight, high-performance telemetry prototype utilizing our existing PostGIS schemas.

---

## 4. Geofence Alert State Machine

```
                 Telemetry Coordinate Ping: [x] (lon, lat)
                                     |
                                     v
                        [PostGIS Geofence Query]
                    * Check: ST_Contains(geom, point)
                    * Returns list of current zones (e.g. {"Zone A"})
                                     |
                                     v
                       [Verify Last Stored State]
                    * Compare current list with last list
                                     |
             /-----------------------+-----------------------\
            /                                                 \
   (Not in last, in current)                         (In last, not in current)
            |                                                 |
            v                                                 v
    [Trigger ENTER event]                             [Trigger EXIT event]
   * Alert: Entered Zone A                           * Alert: Exited Zone A
```

---

## 5. Security & Verification Impact

*   **Security**: Inputs are parameterized. Telemetry route validates vehicle and coordinates keys before executing spatial checks.
*   **Verification**: We run our simulation script to generate vehicle movements along OSRM paths and verify that entering/exiting geofences triggers console log alerts.
