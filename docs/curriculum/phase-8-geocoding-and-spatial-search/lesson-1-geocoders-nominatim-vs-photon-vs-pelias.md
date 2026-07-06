# Phase 8: Geocoding & Spatial Search
## Lesson 8.1: Geocoding Engines (Nominatim vs Photon vs Pelias)

---

### 1. Concept

**Geocoding** is the process of converting a human-readable text address (e.g. "Vaduz Castle") into geographic coordinate points (e.g. `lon 9.524, lat 47.139`). **Reverse Geocoding** is the opposite: converting a coordinate point back into a structured text address.

Because OpenStreetMap data is unstructured (nodes, ways, and relations tagged with free-form text keys), we need specialized geocoding search engines to parse string inputs, resolve hierarchical spatial relations, and score search results based on relevance.

---

### 2. Architecture

The following diagram maps the structural ingestion pipeline of the major open-source geocoders:

```
                            OSM Planet Data (.osm.pbf)
                                        |
             /--------------------------+--------------------------\
            /                           |                           \
        Nominatim                     Photon                       Pelias
   * PostgreSQL + PostGIS      * Java + Elasticsearch      * Node.js + Elasticsearch
   * Direct relational tables  * Reads Nominatim database  * Imports multi-sources
   * High-accuracy hierarchy   * Autocomplete-as-you-type  * Modular microservices
   * Slow, CPU-heavy imports   * Fast in-memory search     * Extensible data schemas
```

---

### 3. Real World Example

In a **Ride-Hailing Dashboard** (like Uber or Grab):
*   **Geocoding**: A passenger types "Städtle 36" into the destination search bar. The search bar must return matching locations dynamically as they type (**Autocomplete**). Photon is optimal for this because Elasticsearch serves fuzzy prefix searches in milliseconds.
*   **Reverse Geocoding**: The driver stops the car, and the app must resolve the exact address of their current coordinates. Nominatim is used to fetch the hierarchical intersection details (street name, building number, city quadrant).

---

### 4. Why It Exists

A raw text search in databases using simple indexes (like B-Tree) fails because:
1.  **Address Parsing**: Addresses contain variable word orders (e.g. "36 Städtle, Vaduz" vs "Vaduz Städtle 36"). The search engine must tokenize and parse strings into structural semantic components (Street, City, Postcode, Country) using libraries like `libpostal`.
2.  **Spelling Mistakes**: Users frequently make typos. Geocoders must execute fuzzy matching to return correct results despite spelling differences.

---

### 5. How It Works

#### 1. Nominatim
Nominatim is the reference geocoding engine for OpenStreetMap. It parses OSM relations to build a hierarchical address tree in a PostGIS database.
*   *Strengths*: Extremely accurate, supports structured search parameters, handles complex spatial bounds.
*   *Weaknesses*: Slow import times (importing the global planet takes up to 4 days on high-spec servers), high RAM requirements, and lacks native fast autocomplete support.

#### 2. Photon (by Komoot)
Photon is an autocomplete-as-you-type search engine. It operates by indexing Nominatim's database records directly into **Elasticsearch**.
*   *Strengths*: High speed, built-in fuzzy matching, supports multilingual searches.
*   *Weaknesses*: Relies on Nominatim for initial database parsing; Elasticsearch index files are large.

#### 3. Pelias (by Mapzen)
A modular Node.js-based geocoder backed by Elasticsearch.
*   *Strengths*: Aggregates multiple datasets (OSM, OpenAddresses, Who's on First), allowing you to merge municipal address databases with OSM.
*   *Weaknesses*: Multi-service architecture is complex to orchestrate.

---

### 6. Code Example

Here is a comparison of HTTP API contracts for geocoding search queries across engines:

```bash
# 1. Nominatim Structured Query
# format=json: Return structured JSON
# addressdetails=1: Include full address hierarchy details
curl -s "https://nominatim.openstreetmap.org/search?q=Städtle+36,+Vaduz&format=json&addressdetails=1"

# 2. Photon Autocomplete Query
# q=caf: Search query (supports partial prefixes)
# limit=5: Restrict returned matches
# lon/lat: Prioritize results near active map center
curl -s "http://localhost:2322/api/?q=caf&limit=5&lon=9.52&lat=47.16"

# 3. Pelias Search Query
curl -s "http://localhost:4000/v1/search?text=Vaduz+Castle&size=5"
```

---

### 7. Folder Structure

We organize API routes and geocoding schemas under our frontend client and database workspace packages:

```
packages/
├── database/
│   └── src/
│       └── schema.sql       # Initializes trigram fuzzy search extensions
└── frontend/
    └── src/
        └── app/
            └── api/
                └── geocode/
                    └── route.ts # API geocode resolver endpoint
```

---

### 8. Best Practices

*   **Location Biasing**: Always pass the user's current coordinate viewport bounds (or map center coordinates) in your search query API parameters. This ensures that searching for "Starbucks" returns local cafes nearby rather than a match on the other side of the planet.
*   **Fuzzy Thresholds**: Set a reasonable minimum similarity threshold (e.g. `similarity >= 0.3` in Postgres or fuzzy factor `auto` in Elasticsearch) to prevent search results from displaying completely irrelevant matches when handling severe typos.

---

### 9. Common Mistakes

1.  **Overloading Nominatim Public APIs**: Making thousands of client-side requests per minute to the public OSM Nominatim endpoint. This violates the OSM Foundation's usage policies, resulting in your server IP being blocked. Always host your own geocoder (like Photon or local PostGIS search) for enterprise applications.
2.  **Omitting Snap-to-Roads**: Snapping reverse-geocoded address pins to the middle of building polygons rather than snapping to the nearest road access gate segment, resulting in routing engines instructing delivery drivers to park inside courtyards.

---

### 10. Performance Tips

*   **Cache Search Term Results**: Store search term results for common queries (e.g. "airport", "hotel") in a Redis cache with a 24-hour expiration time to avoid hit overhead on your backend database.

---

### 11. Interview Questions

1.  **Why is Elasticsearch (Photon/Pelias) preferred over raw SQL databases for address autocomplete?**
    *   *Answer*: Elasticsearch index structures pre-compile text inputs into **edge $n$-grams** (e.g., tokenizing "Cafe" into "c", "ca", "caf", "cafe"). During keystroke searches, Elasticsearch performs in-memory prefix matches against these pre-computed token tables, returning results in under 5ms, whereas standard SQL databases must evaluate complex index patterns on-the-fly, creating bottlenecks.
2.  **Explain the role of libpostal in modern geocoding pipelines.**
    *   *Answer*: `libpostal` is a C library that uses statistical NLP (Natural Language Processing) to parse messy global address strings into structured semantic components (e.g., identifying that "36" is a house number and "Städtle" is a street name in "Städtle 36, Vaduz"). This normalization step ensures that the geocoder maps the search tokens to the correct database column index lanes.

---

### 12. Principal Engineer Notes

At global enterprise scale (like **Mapbox Geocoding**), search strings are parsed using machine learning classifiers.
Incoming text is passed through an address parser model that identifies spelling layouts, language contexts, and country codes before querying Elasticsearch clusters. Results are merged and re-ranked using localized population indices (favoring larger cities over tiny villages with matching names).

---

### 13. Homework

1.  **API comparison**: Analyze the differences in address hierarchy tags between a Nominatim search response and a Pelias search response.
2.  **Scaling calculations**: Estimate the size of the Elasticsearch index required to store a full Geonames planet dataset (containing 11 million geographic features).

---

### 14. Mini Project

Write a Node script that pulls the Nominatim public search result for your home address, normalizes it, and outputs a formatted mailing address label card.
