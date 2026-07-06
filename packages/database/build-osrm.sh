#!/usr/bin/env bash

# Stop script on first error
set -e

# Define directories relative to project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

PBF_FILE="$SCRIPT_DIR/liechtenstein-latest.osm.pbf"
OSRM_IMAGE="osrm/osrm-backend:latest"

echo "=========================================================="
echo " Starting OSRM Graph Preprocessor Pipeline                "
echo "=========================================================="

# 1. Verify that the OSM PBF file exists
if [ ! -f "$PBF_FILE" ]; then
    echo "[OSRM] Error: PBF file not found at $PBF_FILE"
    echo "       Please run the OSM import script first to download it."
    exit 1
fi

# 2. Run osrm-extract
echo "[OSRM] 1/3: Extracting road networks topology using car profile..."
docker run --rm \
  -v "$SCRIPT_DIR:/data" \
  "$OSRM_IMAGE" \
  osrm-extract -p /opt/car.lua /data/liechtenstein-latest.osm.pbf

# 3. Run osrm-partition
echo "[OSRM] 2/3: Partitioning the extracted road network cells..."
docker run --rm \
  -v "$SCRIPT_DIR:/data" \
  "$OSRM_IMAGE" \
  osrm-partition /data/liechtenstein-latest.osrm

# 4. Run osrm-customize
echo "[OSRM] 3/3: Customizing speed limits and turn penalties..."
docker run --rm \
  -v "$SCRIPT_DIR:/data" \
  "$OSRM_IMAGE" \
  osrm-customize /data/liechtenstein-latest.osrm

echo "=========================================================="
echo " OSRM Graph Extraction Build Finished Successfully         "
echo "=========================================================="
