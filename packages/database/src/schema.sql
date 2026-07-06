-- Enable PostGIS Extension and Trigram Extension
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Points of Interest (POIs) Table
CREATE TABLE IF NOT EXISTS pois (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    tags JSONB,
    geom GEOMETRY(Point, 4326) NOT NULL
);

-- Index the geometry column using Generalized Search Tree (GiST)
-- Set fillfactor to 90 for read-heavy query optimization
CREATE INDEX IF NOT EXISTS idx_pois_geom ON pois USING gist(geom) WITH (fillfactor = 90);


-- 2. Geofence Zones / Boundaries Table
CREATE TABLE IF NOT EXISTS geofences (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    tags JSONB,
    geom GEOMETRY(Polygon, 4326) NOT NULL
);

-- Index the polygon geometries using GiST
CREATE INDEX IF NOT EXISTS idx_geofences_geom ON geofences USING gist(geom) WITH (fillfactor = 90);
