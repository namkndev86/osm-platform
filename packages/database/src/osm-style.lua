-- Custom osm2pgsql flexible stylesheet for the GIS Platform
-- Enforces clean database tables, maps geometries, and filters unused tags

-- Define custom Point table for POIs
local osm_pois = osm2pgsql.define_table({
    name = 'osm_pois',
    ids = { type = 'any', id_column = 'osm_id', type_column = 'osm_type' },
    columns = {
        { column = 'name', type = 'text' },
        { column = 'amenity', type = 'text' },
        { column = 'shop', type = 'text' },
        { column = 'tourism', type = 'text' },
        { column = 'tags', type = 'jsonb' },
        { column = 'geom', type = 'point', projection = 4326, not_null = true }
    }
})

-- Define custom LineString table for road networks
local osm_roads = osm2pgsql.define_table({
    name = 'osm_roads',
    ids = { type = 'way', id_column = 'osm_id' },
    columns = {
        { column = 'name', type = 'text' },
        { column = 'highway', type = 'text' },
        { column = 'surface', type = 'text' },
        { column = 'maxspeed', type = 'text' },
        { column = 'geom', type = 'linestring', projection = 4326, not_null = true }
    }
})

-- Define custom Polygon table for building footprints
local osm_buildings = osm2pgsql.define_table({
    name = 'osm_buildings',
    ids = { type = 'area', id_column = 'osm_id' },
    columns = {
        { column = 'name', type = 'text' },
        { column = 'building', type = 'text' },
        { column = 'geom', type = 'multipolygon', projection = 4326, not_null = true }
    }
})

-- Helper to filter out common tags to build clean JSONB payloads
local function clean_tags(tags)
    local cleaned = {}
    local skip = {
        name = true, amenity = true, shop = true, tourism = true,
        highway = true, surface = true, maxspeed = true, building = true
    }
    for k, v in pairs(tags) do
        if not skip[k] then
            cleaned[k] = v
        end
    end
    return cleaned
end

-- 1. Node Processor
function osm2pgsql.process_node(object)
    local amenity = object.tags.amenity
    local shop = object.tags.shop
    local tourism = object.tags.tourism

    -- Check if it constitutes a Point of Interest (POI)
    if amenity or shop or tourism then
        osm_pois:insert({
            name = object.tags.name,
            amenity = amenity,
            shop = shop,
            tourism = tourism,
            tags = clean_tags(object.tags),
            geom = object:as_point()
        })
    end
end

-- 2. Way Processor
function osm2pgsql.process_way(object)
    local highway = object.tags.highway
    local building = object.tags.building

    -- Check if it is a road segment
    if highway then
        osm_roads:insert({
            name = object.tags.name,
            highway = highway,
            surface = object.tags.surface,
            maxspeed = object.tags.maxspeed,
            geom = object:as_linestring()
        })
    end

    -- Check if it is a building loop (closed way)
    if building and object.is_closed then
        osm_buildings:insert({
            name = object.tags.name,
            building = building,
            geom = object:as_polygon()
        })
    end
end

-- 3. Relation Processor (for Multipolygons)
function osm2pgsql.process_relation(object)
    local building = object.tags.building
    local type = object.tags.type

    -- Process building multipolygon relations
    if building and type == 'multipolygon' then
        osm_buildings:insert({
            name = object.tags.name,
            building = building,
            geom = object:as_multipolygon()
        })
    end
end
