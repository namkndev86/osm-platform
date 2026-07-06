/**
 * WGS84 ellipsoid semi-major axis in meters.
 * Equivalent to the equatorial radius of the Earth.
 */
export const EARTH_RADIUS_WGS84 = 6378137.0;

/**
 * Maximum latitude limit for Web Mercator (EPSG:3857) projection.
 * At this latitude, the Mercator projection square bounds match the equatorial circumference.
 * Approximately 85.05112878 degrees.
 */
export const MAX_MERCATOR_LATITUDE = 85.05112877980659;

export interface Point2D {
  x: number;
  y: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Converts a WGS84 Geographic Coordinate (EPSG:4326) in degrees to
 * a Spherical Web Mercator Projected Coordinate (EPSG:3857) in meters.
 *
 * @param coord Latitude and Longitude in degrees.
 * @returns Projected coordinates {x, y} in meters.
 * @throws Error if coordinates are out of physical bounds (lat: [-90, 90], lng: [-180, 180]).
 */
export function forwardMercator(coord: LatLng): Point2D {
  const { lat, lng } = coord;

  // Validation of input range
  if (lat < -90.0 || lat > 90.0) {
    throw new Error(`Latitude must be between -90 and 90 degrees. Received: ${lat}`);
  }
  if (lng < -180.0 || lng > 180.0) {
    throw new Error(`Longitude must be between -180 and 180 degrees. Received: ${lng}`);
  }

  // Clamp latitude to Web Mercator projection limits
  const clampedLat = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, lat));

  // Longitude projection: x = R * lambda
  const x = EARTH_RADIUS_WGS84 * (lng * Math.PI / 180.0);

  // Latitude projection: y = R * ln(tan(pi/4 + phi/2))
  const latRad = clampedLat * Math.PI / 180.0;
  const y = EARTH_RADIUS_WGS84 * Math.log(Math.tan(Math.PI / 4.0 + latRad / 2.0));

  return { x, y };
}

/**
 * Converts a Spherical Web Mercator Projected Coordinate (EPSG:3857) in meters
 * back to a WGS84 Geographic Coordinate (EPSG:4326) in degrees.
 *
 * @param point Projected coordinates {x, y} in meters.
 * @returns Geographic coordinates {lat, lng} in degrees.
 */
export function inverseMercator(point: Point2D): LatLng {
  const { x, y } = point;

  // Longitude: lambda = x / R
  const lng = (x / EARTH_RADIUS_WGS84) * (180.0 / Math.PI);

  // Latitude: phi = 2 * arctan(e^(y / R)) - pi / 2
  const latRad = 2.0 * Math.atan(Math.exp(y / EARTH_RADIUS_WGS84)) - Math.PI / 2.0;
  const lat = latRad * (180.0 / Math.PI);

  return { lat, lng };
}
