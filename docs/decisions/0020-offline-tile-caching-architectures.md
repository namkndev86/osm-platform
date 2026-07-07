# ADR-0020: Offline Tile Caching Architectures

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

Logistics applications operate in areas of weak connectivity. Map displays must not go blank when HTTP requests to Martin tile servers fail. We must cache vector map tiles locally on the client.

---

## 2. Decision

We choose to implement an in-browser IndexedDB cache manager. Map tile fetch requests are intercepted: if connection is healthy, we fetch tiles from the server and populate the database; if offline, we serve cached `.pbf` tiles directly from IndexedDB, preserving basemap visualization.
