# Phase 13: Route Buffers & Proximity Analytics
## Lesson 13.3: Proximity Alerts & Real-Time Notifications

---

### 1. Concept

**Proximity Alerting** triggers notification events when moving assets (e.g. delivery trucks, drones, or service vehicles) enter a target distance boundary around static coordinates (e.g. delivery points, depot entries, or hazard sectors). It blends real-time telemetry streams, geodesic distance tracking, and event emission pipelines.

---

### 2. Architecture

The following diagram maps the proximity alert detection pipeline:

```
                            Moving Vehicle Telemetry Ping
                                          |
                                          v
                      [Evaluate distance to destination point]
                    * ST_Distance(vehicle_geom, destination_geom)
                                          |
                                          v
                               Is distance <= Limit?
                               /                    \
                       (Yes)  /                      \  (No)
                             v                        v
                    Trigger Alert Event         Maintain Idle State
                    * Emit "Arriving Now"       * Log status
```

---

### 3. Real World Example

In a **Last-Mile Delivery Notification Feed** (like Amazon Logistics or FedEx):
*   A delivery truck is carrying a package to a residential address. The customer wants a notification when the driver is within 500 meters of their home.
*   **Without Proximity Alerting**: The customer must refresh the map manually to estimate when the driver will arrive.
*   **With Proximity Alerting**: As the vehicle coordinates update, the backend calculates the geodesic distance to the destination. Once the distance falls below 500 meters, it triggers a proximity event, sending a SMS notification: "Your courier is arriving now!"

---

### 4. Why It Exists

*   **Estimated Time of Arrival (ETA) validation**: Traffic fluctuations make simple time-based estimates unreliable. Metric proximity alerts provide a physical trigger that remains accurate regardless of gridlocks.
*   **Safety Warning Systems**: Mining and construction sites set proximity alerts around heavy machinery. If a worker walking on site approaches within 10 meters of an active excavator, both the excavator screen and the worker's vest trigger alarm sounds.

---

### 5. How It Works

#### Real-Time Distance checks
Every time the telemetry stream receives a vehicle ping:
1.  Query PostGIS to calculate the distance between the vehicle's coordinates and the destination:
    `ST_Distance(vehicle_geom::geography, target_geom::geography)`
2.  If the distance is less than or equal to the alert threshold (e.g. 500m), check if the alert was already triggered (to prevent duplicate alerts).
3.  Emit the alert event and update the vehicle's state in memory or Redis.

#### State Registers
To prevent duplicate alerts, the system tracks the state of each alert:
```typescript
interface AlertRegister {
  vehicle_id: string;
  target_id: string;
  is_triggered: boolean;
}
```

---

### 6. Code Example

Here is a TypeScript implementation of a proximity alert checker inside a telemetry handler:

```typescript
export interface ProximityAlert {
  vehicle_id: string;
  target_id: string;
  distance_meters: number;
  message: string;
}

// Stores alert trigger states to prevent duplicate notifications
const triggeredAlerts = new Set<string>();

export function evaluateProximityAlert(
  vehicleId: string,
  targetId: string,
  currentDistance: number,
  thresholdMeters: number
): ProximityAlert | null {
  const alertKey = `${vehicleId}:${targetId}`;

  // If distance falls below threshold and alert hasn't fired yet
  if (currentDistance <= thresholdMeters && !triggeredAlerts.has(alertKey)) {
    triggeredAlerts.add(alertKey);
    return {
      vehicle_id: vehicleId,
      target_id: targetId,
      distance_meters: currentDistance,
      message: `🔔 Proximity Alert: Vehicle ${vehicleId} is within ${currentDistance.toFixed(0)}m of target ${targetId}`
    };
  }

  // Reset alert trigger state if vehicle moves away
  if (currentDistance > thresholdMeters + 50 && triggeredAlerts.has(alertKey)) {
    triggeredAlerts.delete(alertKey);
  }

  return null;
}
```

---

### 7. Folder Structure

```
packages/
└── frontend/
    └── src/
        └── app/
            └── api/
                └── telemetry/
                    └── route.ts # Geofence and proximity alert evaluation
```

---

### 8. Best Practices

*   **Implement Hysteresis**: Add a buffer margin (e.g. 50 meters) when resetting alert trigger states. If a vehicle crosses the threshold back and forth due to GPS drift, this prevents triggering redundant alerts.
*   **Scale using Redis Pub/Sub**: In enterprise setups, publish proximity alerts to a Redis message channel (`redisClient.publish('proximity-alerts', JSON.stringify(alert))`) to allow notification workers to process messages asynchronously.

---

### 9. Common Mistakes

1.  **Duplicate Alerts Spam**: Firing alerts continuously on every telemetry ping while the vehicle remains inside the proximity zone. Use a trigger state register to ensure alerts fire exactly once.
2.  **Evaluating every coordinate point**: Checking distance thresholds against all destinations in the database on every ping. Filter candidates using bounding box constraints before running distance checks.

---

### 10. Performance Tips

*   **Geohash Pre-filtering**: Convert both vehicle and target coordinates to Geohashes. If the Geohash prefixes do not match (meaning they are in different regions), skip the distance calculation to save CPU resources.

---

### 11. Interview Questions

1.  **How do you prevent geofence perimeter bouncing (alert flapping) in proximity alerting systems?**
    *   *Answer*: Alert flapping is prevented by applying **hysteresis**. Once an alert is triggered (e.g. distance $\le 500$ meters), we do not reset the trigger state until the vehicle moves beyond the threshold plus a buffer margin (e.g., distance $> 550$ meters). This prevents GPS drift from triggering duplicate alerts when the vehicle is parked near the border.
2.  **How would you model proximity alerts for a drone delivery fleet tracking 1,000 active packages?**
    *   *Answer*: Each package coordinate is stored as a destination point. As drones report telemetry pings, we run a query filtering destinations where the drone's coordinates overlap within a bounding box. We calculate the exact distance to these candidates using `ST_Distance` on geography types. If the distance falls below the threshold, we trigger the alert and set its state in Redis, preventing duplicate alerts.

---

### 12. Principal Engineer Notes

At global fleet scale (like **Uber Driver Dispatch**), proximity alerts are calculated using grid indexing.
Vehicles and destinations are indexed using H3 cells, and distance checks are only evaluated for assets that fall within adjacent cells, minimizing database query loads.

---

### 13. Homework

1.  **Hysteresis configuration**: Calculate the minimum distance margin required to prevent GPS drift of $\pm 10$ meters from triggering duplicate alerts.
2.  **Notification workers**: Design a system architecture diagram showing how proximity alerts are published to a Redis channel and consumed by an email worker service.

---

### 14. Mini Project

Build a Node script that simulates a vehicle driving along a path, checks proximity to a target coordinate, and prints alerts to the console when thresholds are crossed.
