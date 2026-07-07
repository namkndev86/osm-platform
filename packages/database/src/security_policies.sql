-- Spatial Security Policies & Row-Level Security Configuration

-- 1. Enable Row-Level Security on Telemetry tracking table
ALTER TABLE osm_telemetry ENABLE ROW LEVEL SECURITY;

-- 2. Define Driver/Vehicle Isolation Access Policy
-- Restricts coordinate reads to the vehicle ID set in the current database session variables
DROP POLICY IF EXISTS telemetry_vehicle_isolation ON osm_telemetry;
CREATE POLICY telemetry_vehicle_isolation ON osm_telemetry
  FOR ALL
  TO public
  USING (vehicle_id = current_setting('osm_platform.current_vehicle_id', true))
  WITH CHECK (vehicle_id = current_setting('osm_platform.current_vehicle_id', true));

-- 3. Geographic Obfuscation Privacy Snap Utility
-- Truncates GPS coordinate precision to protect user drop-off privacy (e.g. snap size 0.0001 represents ~11m)
CREATE OR REPLACE FUNCTION obfuscate_coordinate(
  geom geometry, 
  snap_grid_size double precision DEFAULT 0.0001
)
RETURNS geometry AS $$
BEGIN
  IF geom IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- ST_SnapToGrid aligns vertices of input geometries to a specified grid size, truncating precision
  RETURN ST_SnapToGrid(geom, snap_grid_size);
END;
$$ LANGUAGE plpgsql IMMUTABLE;
