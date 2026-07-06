import { LatLng } from "./crs.js";

/**
 * Mean radius of the Earth in meters for spherical models (e.g. Haversine).
 */
export const EARTH_MEAN_RADIUS_METERS = 6371008.8;

/**
 * WGS-84 ellipsoidal constants
 */
const WGS84_SEMI_MAJOR_AXIS = 6378137.0; // meters (a)
const WGS84_SEMI_MINOR_AXIS = 6356752.314245; // meters (b)
const WGS84_FLATTENING = 1.0 / 298.257223563; // (f)

/**
 * Calculates the great-circle distance between two points on the Earth's surface
 * using the Haversine formula.
 *
 * @param p1 Starting coordinate {lat, lng}
 * @param p2 Destination coordinate {lat, lng}
 * @returns Geodesic distance in meters.
 */
export function calculateHaversineDistance(p1: LatLng, p2: LatLng): number {
  const lat1Rad = p1.lat * Math.PI / 180.0;
  const lat2Rad = p2.lat * Math.PI / 180.0;
  const deltaLat = (p2.lat - p1.lat) * Math.PI / 180.0;
  const deltaLng = (p2.lng - p1.lng) * Math.PI / 180.0;

  const a = Math.sin(deltaLat / 2.0) * Math.sin(deltaLat / 2.0) +
            Math.cos(lat1Rad) * Math.cos(lat2Rad) *
            Math.sin(deltaLng / 2.0) * Math.sin(deltaLng / 2.0);

  const c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));

  return EARTH_MEAN_RADIUS_METERS * c;
}

/**
 * Calculates the geodesic distance between two points on the WGS-84 ellipsoid
 * using Vincenty's inverse formula. Falls back to Haversine if equations fail to converge.
 *
 * @param p1 Starting coordinate {lat, lng}
 * @param p2 Destination coordinate {lat, lng}
 * @param options Configuration for Vincenty calculations
 * @returns Geodesic distance in meters.
 */
export function calculateVincentyDistance(
  p1: LatLng,
  p2: LatLng,
  options: { maxIterations?: number; tolerance?: number } = {}
): { distance: number; converged: boolean; method: "Vincenty" | "HaversineFallback" } {
  const maxIterations = options.maxIterations ?? 200;
  const tolerance = options.tolerance ?? 1e-12;

  const lat1 = p1.lat;
  const lng1 = p1.lng;
  const lat2 = p2.lat;
  const lng2 = p2.lng;

  // 1. Check for coincident points (same coordinates)
  if (Math.abs(lat1 - lat2) < 1e-9 && Math.abs(lng1 - lng2) < 1e-9) {
    return { distance: 0.0, converged: true, method: "Vincenty" };
  }

  const f = WGS84_FLATTENING;
  const a = WGS84_SEMI_MAJOR_AXIS;
  const b = WGS84_SEMI_MINOR_AXIS;

  const L = (lng2 - lng1) * Math.PI / 180.0;
  const U1 = Math.atan((1.0 - f) * Math.tan(lat1 * Math.PI / 180.0));
  const U2 = Math.atan((1.0 - f) * Math.tan(lat2 * Math.PI / 180.0));

  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);

  let lambda = L;
  let lambdaPrev = 0.0;
  let iter = 0;

  let sinSigma = 0.0;
  let cosSigma = 0.0;
  let sigma = 0.0;
  let sinAlpha = 0.0;
  let cosSqAlpha = 0.0;
  let cos2SigmaM = 0.0;

  do {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);

    const term1 = cosU2 * sinLambda;
    const term2 = cosU1 * sinU2 - sinU1 * cosU2 * cosLambda;
    sinSigma = Math.sqrt(term1 * term1 + term2 * term2);

    if (sinSigma === 0.0) {
      // Coincident points along a meridian or antipodal
      return { distance: 0.0, converged: true, method: "Vincenty" };
    }

    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);

    sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1.0 - sinAlpha * sinAlpha;

    // Check for equatorial line (cosSqAlpha == 0)
    cos2SigmaM = cosSqAlpha !== 0.0 ? cosSigma - (2.0 * sinU1 * sinU2) / cosSqAlpha : 0.0;

    const C = (f / 16.0) * cosSqAlpha * (4.0 + f * (4.0 - 3.0 * cosSqAlpha));
    lambdaPrev = lambda;
    lambda = L + (1.0 - C) * f * sinAlpha * (
      sigma + C * sinSigma * (
        cos2SigmaM + C * cosSigma * (
          -1.0 + 2.0 * cos2SigmaM * cos2SigmaM
        )
      )
    );

    // If lambda grows beyond pi, the points are nearly antipodal and Vincenty won't converge
    if (Math.abs(lambda) > Math.PI) {
      break;
    }

    iter++;
  } while (Math.abs(lambda - lambdaPrev) > tolerance && iter < maxIterations);

  // If the algorithm failed to converge, return Haversine fallback
  if (iter >= maxIterations || Math.abs(lambda) > Math.PI) {
    const haversineDist = calculateHaversineDistance(p1, p2);
    return {
      distance: haversineDist,
      converged: false,
      method: "HaversineFallback",
    };
  }

  // Calculate geodesic distance
  const uSq = cosSqAlpha * ((a * a - b * b) / (b * b));
  const A = 1.0 + (uSq / 16384.0) * (4096.0 + uSq * (-768.0 + uSq * (320.0 - 175.0 * uSq)));
  const B = (uSq / 1024.0) * (256.0 + uSq * (-128.0 + uSq * (74.0 - 47.0 * uSq)));
  
  const deltaSigma = B * sinSigma * (
    cos2SigmaM + 0.25 * B * (
      cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM) -
      (1.0 / 6.0) * B * cos2SigmaM * (-3.0 + 4.0 * sinSigma * sinSigma) * (-3.0 + 4.0 * cos2SigmaM * cos2SigmaM)
    )
  );

  const distance = b * A * (sigma - deltaSigma);

  return { distance, converged: true, method: "Vincenty" };
}
