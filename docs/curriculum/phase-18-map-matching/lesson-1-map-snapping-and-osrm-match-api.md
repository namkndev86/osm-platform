# Phase 18: Map Matching & Trajectory Snapping
## Lesson 18.1: Map Snapping & OSRM Match API

---

### 1. Concept

**Map Matching** (or Trajectory Snapping) aligns a sequence of noisy GPS coordinates onto a road network graph. Rather than snapping each coordinate individually (which ignores road direction rules), map matching evaluates the entire path sequence using OSRM's Match API, which uses **Hidden Markov Models (HMM)** to snap coordinates onto connected roads.

---

### 2. Architecture

The following diagram maps track snapping from drifting coordinate points to a snapped route trajectory:

```
        Raw Drifting Coordinates (GPS Noise)        OSRM Snapped Trajectory Path
        
               x   (off road)                              ====================
                    \                                     /
             x-------x   (drifting)                      /====================
```

---

### 3. Real World Example

In a **Fleet Performance tracker** (like UPS dispatch):
*   Drivers stream GPS pings as they make deliveries. Due to tall buildings, coordinates drift off roads into fields or nearby streets.
*   **Without Map Matching**: Distance and fare calculations accumulate errors because the tracking path zigzags off the road.
*   **With Map Matching**: The backend sends the telemetry track to OSRM's Match API, snapping the coordinates to the correct highway path and returning accurate travel distances.

---

### 4. How It Works

#### 1. Hidden Markov Model (HMM)
The OSRM Match engine snaps coordinate sequences by solving transition and measurement probabilities:
*   **Measurement Probability**: The probability that a GPS ping is located a distance $d$ from a candidate road segment (follows a Gaussian distribution).
*   **Transition Probability**: The probability that a vehicle travels between two candidate segments, matching the shortest path distance.
*   **Viterbi Algorithm**: Solves the most probable sequence of road segments that fit the coordinate path, filtering out impossible transitions (e.g. snapping a vehicle across two separate highways in a single second).

#### 2. Next.js Integration
We send coordinate arrays to OSRM's Match API:
`GET http://localhost:5000/match/v1/driving/lon1,lat1;lon2,lat2;...?geometries=geojson&overview=full`
This returns the snapped LineString path geometry.
