# ADR-0009: Geocoding & Spatial Search Architecture

*   **Status**: `Approved`
*   **Date**: 2026-07-06
*   **Deciders**: Antigravity, USER
*   **Consulted**: USER

---

## 1. Context

To build vehicle tracking, address dispatch, and store locators, we need to convert textual search queries (e.g. "cafe") into geographic coordinates (geocoding). We must select:
1.  **Search Backend**: External Nominatim/Photon server cluster versus direct local PostGIS table querying.
2.  **Indexing Engine**: Standard SQL `B-Tree` indexes versus Generalized Inverted Index (`GIN`) with trigram matching.
3.  **Fuzzy Search Mechanics**: How spelling mistakes are resolved in real-time SQL execution.

---

## 2. Options Considered

### Option A: External Nominatim Engine
*   **Summary**: Spin up a Nominatim PostgreSQL/C++ database server.
*   **Pros**: Full-featured hierarchical address lookup (city, county, street level parsing).
*   **Cons**: Extremely resource-heavy. Processing Liechtenstein is fast, but hosting Nominatim for larger regions requires a dedicated database server with at least 32GB RAM and 500GB SSD storage, leading to high operational costs.

### Option B: Local PostGIS Database Search utilizing LIKE Scans
*   **Summary**: Run simple SQL `WHERE name LIKE '%query%'` queries on our `osm_pois` table.
*   **Pros**: Zero extra packages or server dependencies.
*   **Cons**: High query latencies. SQL `LIKE '%pattern%'` (with leading wildcard) cannot utilize standard B-Tree indexes, triggering full table scans. It fails to match typos (e.g., searching for "restarant" returns 0 results).

### Option C: Direct Local PostGIS Querying with GIN Trigram Indexing (Selected)
*   **Summary**: Enable the PostgreSQL `pg_trgm` extension and create GIN indexes on name columns.
*   **Pros**:
    *   **Sub-millisecond Search**: GIN indexes map text trigrams (3-character sequences) into an inverted tree index, allowing fast partial string matching.
    *   **Fuzzy Matching**: Matches misspelled strings based on string similarity scores.
    *   **Lightweight**: Relies entirely on the existing database container with zero extra service overhead.
*   **Cons**: Lacks advanced hierarchical address parsing (e.g., matching "Vaduz Städtle 36" requires matching both POI name and street tag columns).

---

## 3. Decision

We chose **Option C (Local PostGIS with GIN Trigram Indexing)**. It fits our requirements for a lightweight, self-contained, enterprise monorepo setup while yielding fast search queries.

---

## 4. Inverted Trigram Index Mechanics

```
Text: "Cafe"   ===>   Trigrams: {"  c", " ca", "caf", "afe", "fe "}
                                            |
                                            v
                                  GIN Inverted Index Tree
                                  /         |         \
                             ["caf"]     ["afe"]    ["fe "]
                                |           |          |
                                v           v          v
                           [Row IDs: 104, 1502, 2901, 3450]
```

---

## 5. Security & Verification Impact

*   **Security**: Search input is sanitized using parametrized node-postgres variables (`$1`) to prevent SQL Injection attacks.
*   **Verification**: We query the `/api/geocode` endpoint with search strings (like `cafe` or `supermarket`) and verify it returns correct JSON features.
