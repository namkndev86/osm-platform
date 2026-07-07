# Phase 16: Indoor Mapping & Floor-Level Navigation
## Lesson 16.1: Indoor GIS Standards & IMDF

---

### 1. Concept

**Indoor Mapping** represents indoor environments (rooms, corridors, stairwells, and levels) inside GIS portals. Unlike standard outdoor GIS datasets where positions reside on a single 2D plane, indoor mapping layers incorporate a vertical dimension ($Z$-index or Level attributes) to catalog floor stacks, enabling floor selection and vertical pathfinding.

---

### 2. Architecture

The following diagram maps the floor stack relationship model:

```
        Floor Level 2 (Level 2)       +-----------------------+   <-- Filter: floor=2
                                      |   Room 201 | Corridor |
        Floor Level 1 (Level 1)       +-----------------------+   <-- Filter: floor=1
                                      |   Room 101 | Corridor |
        Floor Level 0 (Ground)        +-----------------------+   <-- Filter: floor=0 (default)
                                      |   Lobby    | Entry    |
```

---

### 3. Real World Example

In a **Warehouse Inventory Tracker** (like Amazon Fulfillment Centers):
*   To locate a specific bin, pickers must navigate across multiple floor levels in a multi-story warehouse facility.
*   **Without Indoor GIS**: Maps show all items overlapping on a single coordinate map, making search impossible.
*   **With Indoor GIS**: Picking maps filter POIs by the picker's current floor level, rendering only items located on their level.

---

### 4. How It Works

#### 1. Database Schema
Dynamic POI features are tagged with a `floor` integer attribute representing their vertical elevation:
*   `floor = 0` (Ground level)
*   `floor = 1` (First floor)
*   `floor = 2` (Second floor)

#### 2. GPU Layer Filtering
To render layers in the browser, MapLibre uses filters to show only the items matching the user's active floor selection, filtering out other layers:
```typescript
map.setFilter('pois-circle', ['==', ['to-number', ['get', 'floor']], selectedFloor]);
```

---

### 5. Best Practices

*   **Implement default fallbacks**: When a feature lacks a `floor` tag, default it to Floor 0. This ensures standard outdoor maps load correctly when floor select modules are inactive.
*   **Use IMDF schemas**: For complex facilities (airports, stations), adapt your schemas to match the **Indoor Mapping Data Format (IMDF)**, declaring rooms, levels, and unit cells.
