# Developer Setup & Runbook: Local GIS Platform

This guide walks you through starting the OpenStreetMap GIS Platform container services, compiling travel graphs, importing datasets, and launching the Next.js web portal locally.

---

## 1. Prerequisites

Before starting, ensure your local development environment has:
*   **Docker** & **Docker Compose**
*   **Node.js** (v20+ recommended)
*   **pnpm** (v10+ recommended)

---

## 2. Setup Sequence

### Step 1: Install & Build Node Dependencies
From the repository root directory, bootstrap monorepo dependencies and build the internal TypeScript workspace packages:
```bash
pnpm install
pnpm -r build
```

### Step 2: Spin Up GIS Docker Services
Navigate to the database package and boot the local container stack:
```bash
cd packages/database
docker compose up -d
```
This launches the following background services:
*   **PostGIS** (`osm_postgis_test`): Listening on port **`5435`**.
*   **Martin Vector Tile Server** (`osm_martin_test`): Listening on port **`3000`**.
*   **OSRM Routing Engine** (`osm_osrm_test`): Listening on port **`5000`**.
*   **Redis Cache** (`osm_redis_test`): Listening on port **`6379`**.

### Step 3: Build Route Graphs & Import OSM Geometries (First-time only)
To load map data (using the pre-packaged Liechtenstein OSM excerpt):

1.  **Extract & build OSRM route graphs**:
    ```bash
    # Inside packages/database/
    ./build-osrm.sh
    ```
2.  **Import geometries to PostGIS**:
    ```bash
    # Inside packages/database/
    ./import-osm.sh
    ```

---

## 3. Verify Backend Services

Run checks to confirm the tile server and routing endpoints respond:
```bash
# Verify OSRM path solving:
./verify-routing.sh

# Verify Martin tile catalog:
./verify-tiles.sh
```

---

## 4. Run the Map Web Portal

Run the Next.js frontend development server from the repository root:
```bash
# Return to root directory:
cd ../..

# Launch Next.js dev server:
pnpm --filter @osm-platform/frontend dev
```
Next.js will automatically fall back to **`http://localhost:3001`** since the Martin Tile Server occupies port `3000`.

---

## 5. Local Port Reference

| Service Name | Port | Container Name | Health Check / Protocol |
| :--- | :--- | :--- | :--- |
| **Martin Tile Server** | `3000` | `osm_martin_test` | `http://localhost:3000/catalog.json` |
| **Next.js Web Portal** | `3001` | *(Host)* | `http://localhost:3001` |
| **OSRM Engine** | `5000` | `osm_osrm_test` | `http://localhost:5000/route/v1/driving/...` |
| **Redis Cache** | `6379` | `osm_redis_test` | `redis-cli ping` |
| **Postgres/PostGIS** | `5435` | `osm_postgis_test` | `pg_isready -p 5435` |
