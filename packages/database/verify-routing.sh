#!/usr/bin/env bash

# Stop script on first error
set -e

# Define directories relative to project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

CONTAINER_OSRM="osm_osrm_test"
OSRM_URL="http://localhost:5000"

echo "=========================================================="
echo " Starting OSRM Routing Verification                       "
echo "=========================================================="

# 1. Spin up the docker containers
echo "[ROUTE] Starting PostGIS, Martin, and OSRM services..."
docker compose -f "$SCRIPT_DIR/docker-compose.yml" up -d

# 2. Wait for OSRM to be responsive
echo "[ROUTE] Waiting for OSRM Routing Server to become responsive..."
until curl -s "$OSRM_URL/route/v1/driving/9.521,47.161;9.528,47.165" >/dev/null; do
    echo "        OSRM is not ready yet, retrying in 2 seconds..."
    sleep 2
done
echo "[ROUTE] OSRM Routing Server is responsive."

# 3. Request a driving route inside Liechtenstein
# From: lon 9.521, lat 47.161 -> To: lon 9.528, lat 47.165
ROUTE_QUERY="route/v1/driving/9.521,47.161;9.528,47.165?geometries=geojson&overview=full"
echo "[ROUTE] Querying route from: $OSRM_URL/$ROUTE_QUERY..."

# Fetch headers and response body
RESPONSE=$(curl -s "$OSRM_URL/$ROUTE_QUERY")

# Pretty-print or check key values in JSON response
if [[ "$RESPONSE" == *"LineString"* && "$RESPONSE" == *"coordinates"* ]]; then
    DISTANCE=$(echo "$RESPONSE" | grep -o '"distance":[0-9.]*' | head -n 1 | cut -d: -f2)
    DURATION=$(echo "$RESPONSE" | grep -o '"duration":[0-9.]*' | head -n 1 | cut -d: -f2)
    
    echo "        [Success] OSRM Route resolved successfully!"
    echo "                  - Distance: $DISTANCE meters"
    echo "                  - Duration: $DURATION seconds"
    echo "                  - Geometry: GeoJSON LineString detected"
else
    echo "        [Error] Route resolution failed. Response payload is invalid."
    echo "        Response: $RESPONSE"
    exit 1
fi

echo "=========================================================="
echo " OSRM Routing Verification Finished Successfully          "
echo "=========================================================="
