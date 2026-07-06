# Phase 8: Geocoding & Spatial Search
## Lesson 8.2: PostgreSQL Full-Text Search & Trigram Indexing

---

### 1. Concept

Standard database index lookups (using B-Tree indexes) are optimized for exact matches (`col = 'val'`) or prefix matches (`col LIKE 'val%'`). If you perform a wildcard search (`col LIKE '%val%'`) or have typos, a B-Tree index is ignored, forcing a full table scan.

To solve this, PostgreSQL introduces two text search engines:
1.  **Trigram Similarity (`pg_trgm`)**: Splits text into 3-character substrings and calculates similarity ratios using a **Generalized Inverted Index (GIN)**. This is optimal for fuzzy matching and typo resolution.
2.  **Full-Text Search (FTS)**: Tokenizes sentences into lexemes (words parsed to their roots) and queries them using `tsvector` and `tsquery` GIN indexes. This is optimal for semantic matching.

---

### 2. Architecture

The following diagram compares the text tokenization pathways of both engines:

```
                                 Source Text: "Vaduz"
                                         |
             /---------------------------+---------------------------\
            /                                                         \
    Trigram Splitting (pg_trgm)                                 Lexeme Tokenization (FTS)
   * Splits into 3-char tokens                                 * Normalizes words to dictionary roots
   * Token list: {"  v", " va", "vad", "adu", "duz", "uz "}     * Lexemes list: {'vaduz':1}
   * Evaluated via similarity equations                        * Evaluated via Boolean queries
```

---

### 3. Real World Example

In a **Store Locator** map:
*   A user types "Supr market" (a typo).
    *   **Trigrams**: Matches the query to the database name "Supermarket" because their shared trigram count yield a similarity score greater than the threshold (default `0.3`), returning the store.
    *   **FTS**: Fails to find a match because "supr" and "super" normalize to different lexemes. FTS requires exact word stems.

---

### 4. Why It Exists

To handle search queries at scale, we must bypass full table scans:
*   **LIKE constraints**: Running `LIKE '%cafe%'` on 10 million OSM POIs takes over 2 seconds because PostgreSQL must read every record from disk.
*   **Inverted Indexes**: GIN indexes map text trigrams directly to the IDs of rows containing them. Querying the index takes under 1 millisecond, keeping CPU usage low during searches.

---

### 5. How It Works

#### 1. Trigram Matching (`pg_trgm`)
A trigram is a group of three consecutive characters taken from a string. Trigram similarity is calculated as:
$$\text{Similarity} = \frac{\text{Number of Shared Trigrams}}{\text{Number of Unique Trigrams in Both Strings}}$$
*   **GIN Index (`gin_trgm_ops`)**: Maps each unique trigram to a list of rows containing it.
*   **Similarity Operator (`%`)**: Returns rows where the similarity score is greater than the set threshold (`pg_trgm.similarity_threshold`, default `0.3`).

#### 2. Full-Text Search (FTS)
FTS tokenizes sentences using dictionaries to extract root words:
*   **`to_tsvector('english', text)`**: Compiles text into normalized lexemes.
*   **`to_tsquery('english', query)`**: Parses search terms into logic expressions (`&` for AND, `|` for OR, `!` for NOT).
*   **Match Operator (`@@`)**: Checks if a `tsvector` matches a `tsquery`.

---

### 6. Code Example

The database schema trigram extension registration is defined in [`schema.sql`](file:///home/namnk/ws/github/osm-platform/packages/database/src/schema.sql), and the index creation is automated in [`import-osm.sh`](file:///home/namnk/ws/github/osm-platform/packages/database/import-osm.sh).

Here is the SQL syntax for creating GIN trigram indexes and running a fuzzy similarity search:

```sql
-- 1. Enable pg_trgm extension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Build GIN trigram index on the osm_pois name column
CREATE INDEX IF NOT EXISTS idx_osm_pois_name_trgm 
ON osm_pois USING gin (name gin_trgm_ops);

-- 3. Execute fuzzy similarity search query
-- '%' operator checks if similarity(name, query) > threshold
-- 'similarity(name, query)' returns the score (0.0 to 1.0) for sorting
SELECT 
  name, 
  similarity(name, 'restarant') as score
FROM osm_pois
WHERE name % 'restarant'
ORDER BY score DESC
LIMIT 5;
```

---

### 7. Folder Structure

```
packages/
└── database/
    └── src/
        └── schema.sql       # Registers pg_trgm extension
```

---

### 8. Best Practices

*   **Filter out short queries**: Trigram matching requires strings to be at least 3 characters long to generate a valid trigram. Block search queries that contain only 1 or 2 characters at the frontend level to prevent unnecessary database hits.
*   **FTS and Trigram Hybrid**: Use trigrams for fuzzy matches on names, and use FTS for searching categories/tags (e.g. using `to_tsvector(tags::text)` to index POI metadata).
*   **Adjust Thresholds**: You can set the similarity threshold dynamically at the session level:
    `SET pg_trgm.similarity_threshold = 0.4;`

---

### 9. Common Mistakes

1.  **Using B-Tree with Trigram operations**: Attempting to run a similarity query (`%`) on a column that has a standard B-Tree index. The B-Tree index is ignored. You must use a GIN index configured with `gin_trgm_ops` or a GiST index configured with `gist_trgm_ops`.
2.  **Hardcoding Dictionary Languages**: Compiling your FTS index using the `'english'` parser, but querying it with Spanish or French text. Stop words (like "the" or "and") vary across languages; mismatched dictionaries lead to missing matches.

---

### 10. Performance Tips

*   **GIN vs. GiST for Trigrams**:
    *   `GIN` indexes are faster to query (3x faster than GiST) but are slow to build and consume more disk space. Ideal for read-heavy geocoders.
    *   `GiST` indexes are faster to update and consume less disk space. Ideal for write-heavy tables.

---

### 11. Interview Questions

1.  **How does a GIN trigram index speed up fuzzy text search?**
    *   *Answer*: GIN (Generalized Inverted Index) maps individual 3-character substrings (trigrams) to the IDs of rows that contain them. When a search query is parsed, it is split into trigrams, and the database queries the index to retrieve rows that share the highest number of trigrams, avoiding a full table scan of the text columns.
2.  **Why can't a standard B-Tree index be used for wildcard searches like '%pattern%'?**
    *   *Answer*: A B-Tree index is ordered alphabetically from left to right. When searching with a prefix (`pattern%`), the database can traverse the tree to find the matching alphabetical block. When a wildcard starts with a leading percentage sign (`%pattern%`), the starting character is unknown, forcing the database to scan every entry in the index tree.

---

### 12. Principal Engineer Notes

At enterprise scale, database search indexes can grow to several gigabytes, consuming valuable memory buffers (`shared_buffers`).
Principal Engineers split databases: they maintain a read-only search database replica optimized with GIN trigram indexes for geocoding queries, isolated from the transactional write databases, preserving performance.

---

### 13. Homework

1.  **Index verification**: Write a SQL script that checks if the `idx_osm_pois_name_trgm` index is actively utilized by PostgreSQL during a similarity search query.
2.  **Trigram counting**: Calculate the set of unique trigrams generated for the string "PostGIS".

---

### 14. Mini Project

Write a Node script that runs a benchmark comparing execution speeds of a SQL `LIKE '%cafe%'` query versus a trigram similarity query (`%`) on a table containing 100,000 mock rows.
