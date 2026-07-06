#!/usr/bin/env bash

# Stop script on first error
set -e

# Define directories relative to project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

CONTAINER_DB="osm_postgis_test"
CONTAINER_MARTIN="osm_martin_test"
MARTIN_URL="http://localhost:3000"

echo "=========================================================="
echo " Starting Tile Server Verification                       "
echo "=========================================================="

# 1. Spin up the docker containers
echo "[TILE] Starting PostGIS and Martin services..."
docker compose -f "$SCRIPT_DIR/docker-compose.yml" up -d

# 2. Wait for Martin to be responsive
echo "[TILE] Waiting for Martin Vector Tile Server to become responsive..."
until curl -s "$MARTIN_URL/catalog" >/dev/null; do
    echo "      Martin is not ready yet, retrying in 2 seconds..."
    sleep 2
done
echo "[TILE] Martin Tile Server is responsive."

# 3. Check Martin catalog for table discovery
echo "[TILE] Querying Martin Catalog schema..."
CATALOG=$(curl -s "$MARTIN_URL/catalog")

# Check if tables exist in the catalog JSON response
if [[ "$CATALOG" == *"osm_roads"* && "$CATALOG" == *"osm_pois"* && "$CATALOG" == *"osm_buildings"* ]]; then
    echo "      [Success] Martin has dynamically discovered tables:"
    echo "                - osm_pois"
    echo "                - osm_roads"
    echo "                - osm_buildings"
else
    echo "      [Error] Auto-discovery failed. Catalog does not contain our spatial tables."
    echo "      Catalog response: $CATALOG"
    exit 1
fi

# 4. Request a sample slippy map vector tile
# Coordinates for Liechtenstein center: ~lon 9.52, lat 47.14
# Zoom 14 tile coordinates mapping: 14/8625/5753
TILE_PATH="osm_roads/14/8625/5753"
echo "[TILE] Requesting sample vector tile from: $MARTIN_URL/$TILE_PATH..."

# Fetch headers and response code
HEADERS=$(curl -s -i "$MARTIN_URL/$TILE_PATH")
HTTP_STATUS=$(echo "$HEADERS" | grep -i '^HTTP' | awk '{print $2}')
CONTENT_TYPE=$(echo "$HEADERS" | grep -i '^content-type' | awk '{print $2}' | tr -d '\r')

echo "      Response Status: $HTTP_STATUS"
echo "      Content Type: $CONTENT_TYPE"

# MVT tiles should return 200 OK (or 204 No Content if no features exist in that grid tile)
if [[ "$HTTP_STATUS" == "200" || "$HTTP_STATUS" == "204" ]]; then
    echo "      [Success] Dynamic vector tile request verified successfully!"
else
    echo "      [Error] Failed to request tile. HTTP status: $HTTP_STATUS"
    exit 1
fi

echo "=========================================================="
echo " Tile Server Verification Finished Successfully          "
echo "=========================================================="
