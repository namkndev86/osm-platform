#!/usr/bin/env bash

# Stop script on first error
set -e

# Define directories relative to project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

PBF_URL="https://download.geofabrik.de/europe/liechtenstein-latest.osm.pbf"
PBF_FILE="$SCRIPT_DIR/liechtenstein-latest.osm.pbf"
LUA_FILE="/data/src/osm-style.lua"
DATA_PBF="/data/liechtenstein-latest.osm.pbf"

DB_CONTAINER="osm_postgis_test"
DB_NAME="osm_gis_test"
DB_PORT="5435"
DB_USER="postgres"
DB_PASSWORD="postgres_password"

echo "=========================================================="
echo " Starting OpenStreetMap PostGIS ETL Pipeline             "
echo "=========================================================="

# 1. Download sample PBF extract from Geofabrik if not already present
if [ ! -f "$PBF_FILE" ]; then
    echo "[ETL] Downloading Liechtenstein OSM PBF extract from Geofabrik..."
    curl -L -o "$PBF_FILE" "$PBF_URL"
    echo "[ETL] Download completed successfully."
else
    echo "[ETL] Sample PBF extract already exists: $PBF_FILE"
fi

# 2. Boot up database container using Docker Compose
echo "[ETL] Starting PostGIS container using Docker Compose..."
docker compose -f "$SCRIPT_DIR/docker-compose.yml" up -d

# 3. Wait for PostgreSQL/PostGIS to become healthy
echo "[ETL] Waiting for PostGIS database to accept connections..."
until docker exec "$DB_CONTAINER" pg_isready -U "$DB_USER" -d "$DB_NAME" >/dev/null 2>&1; do
    echo "      Database is not ready yet, retrying in 2 seconds..."
    sleep 2
done
echo "[ETL] PostGIS database is ready."

# 4. Run osm2pgsql flexible style ingestion using Docker
echo "[ETL] Executing osm2pgsql Flex ingestion container..."
docker run --rm \
  --network host \
  -v "$SCRIPT_DIR:/data" \
  iboates/osm2pgsql:latest \
  --create \
  --database="postgresql://$DB_USER:$DB_PASSWORD@127.0.0.1:$DB_PORT/$DB_NAME" \
  --output=flex \
  --style="$LUA_FILE" \
  "$DATA_PBF"

echo "[ETL] Ingestion finished successfully."

# Create trigram indexes on the imported tables for fuzzy search
echo "[ETL] Building GIN trigram indexes on name columns for fuzzy search..."
docker exec -t "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -c "
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_osm_pois_name_trgm ON osm_pois USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_osm_roads_name_trgm ON osm_roads USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_osm_buildings_name_trgm ON osm_buildings USING gin (name gin_trgm_ops);
"

# 5. Run verification query checks
echo "=========================================================="
echo " Verifying Spatial Tables and Records Counts              "
echo "=========================================================="

docker exec -t "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -c "
SELECT 
  (SELECT COUNT(*) FROM osm_pois) as poi_count,
  (SELECT COUNT(*) FROM osm_roads) as road_count,
  (SELECT COUNT(*) FROM osm_buildings) as building_count;
"

echo "[ETL] Pipeline finished successfully."
echo "=========================================================="
