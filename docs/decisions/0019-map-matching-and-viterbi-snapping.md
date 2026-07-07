# ADR-0019: Map Matching & Viterbi Snapping

*   **Status**: `Approved`
*   **Date**: 2026-07-07
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

Dynamic vehicle GPS streams frequently contain spatial drift errors due to high-rise building interference or weak connection signals. Snapping each point to its closest road yields broken paths. We need to snap the entire trajectory to the most probable street path.

---

## 2. Decision

We choose to implement a Next.js snapping route calling the OSRM **Match API** (`/match/v1/driving/`). The OSRM backend solves transition probabilities using the Viterbi algorithm to snap drifting track coordinates onto the road network geometry.
