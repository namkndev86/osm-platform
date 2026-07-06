export type Position = [number, number]; // [longitude, latitude]

export interface GeoJSONGeometry {
  type: "Point" | "MultiPoint" | "LineString" | "MultiLineString" | "Polygon" | "MultiPolygon" | "GeometryCollection";
  coordinates?: any;
  geometries?: GeoJSONGeometry[];
}

export interface GeoJSONFeature {
  type: "Feature";
  geometry: GeoJSONGeometry | null;
  properties: Record<string, any> | null;
  bbox?: number[];
  id?: string | number;
}

export interface GeoJSONFeatureCollection {
  type: "FeatureCollection";
  features: GeoJSONFeature[];
  bbox?: number[];
}

export type GeoJSONAny = GeoJSONGeometry | GeoJSONFeature | GeoJSONFeatureCollection;

/**
 * Calculates the winding order of a standard closed coordinate ring.
 * Uses the Shoelace formula / Green's theorem.
 *
 * @param ring Array of 2D positions (e.g., [[lon, lat], ...]). Must be closed (first === last).
 * @returns "CCW" (Counter-Clockwise) | "CW" (Clockwise) | "Colinear" (Area is zero)
 */
export function calculateWindingOrder(ring: Position[]): "CCW" | "CW" | "Colinear" {
  if (ring.length < 4) {
    return "Colinear";
  }

  let sum = 0.0;
  const n = ring.length;

  for (let i = 0; i < n; i++) {
    const p1 = ring[i];
    const p2 = ring[(i + 1) % n];

    if (!p1 || !p2) continue;

    const x1 = p1[0];
    const y1 = p1[1];
    const x2 = p2[0];
    const y2 = p2[1];

    sum += (x2 - x1) * (y2 + y1);
  }

  if (Math.abs(sum) < 1e-15) {
    return "Colinear";
  }

  // Under geographic coords:
  // - A negative sum indicates Counter-Clockwise (CCW) winding.
  // - A positive sum indicates Clockwise (CW) winding.
  return sum < 0.0 ? "CCW" : "CW";
}

/**
 * Validates whether a Polygon geometry coordinates adhere to RFC 7946 winding order standards
 * (Exterior ring must be CCW, interior holes must be CW).
 *
 * @param polygonCoords Coordinates of the polygon: Array of rings, each ring is an array of Positions.
 * @returns An array of string descriptions of winding errors, or empty if valid.
 */
export function validatePolygonWinding(polygonCoords: Position[][]): string[] {
  const errors: string[] = [];

  if (polygonCoords.length === 0) {
    return errors;
  }

  // 1. Exterior ring must be CCW
  const exterior = polygonCoords[0];
  if (exterior) {
    const extWinding = calculateWindingOrder(exterior);
    if (extWinding === "CW") {
      errors.push("Exterior ring (outer boundary) must follow the Counter-Clockwise (CCW) winding order.");
    } else if (extWinding === "Colinear") {
      errors.push("Exterior ring has zero or near-zero area (colinear coordinates).");
    }
  }

  // 2. Interior rings must be CW
  for (let i = 1; i < polygonCoords.length; i++) {
    const interior = polygonCoords[i];
    if (interior) {
      const intWinding = calculateWindingOrder(interior);
      if (intWinding === "CCW") {
        errors.push(`Interior ring at index ${i} (hole) must follow the Clockwise (CW) winding order.`);
      } else if (intWinding === "Colinear") {
        errors.push(`Interior ring at index ${i} has zero or near-zero area (colinear coordinates).`);
      }
    }
  }

  return errors;
}

/**
 * Validates the basic structural compliance of a GeoJSON object against RFC 7946.
 *
 * @param json The parsed JSON object to validate.
 * @returns Object indicating validity status and any semantic error strings.
 */
export function validateGeoJSON(json: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!json || typeof json !== "object") {
    return { valid: false, errors: ["Input must be a valid JSON object."] };
  }

  const type = json.type;
  if (!type) {
    return { valid: false, errors: ["Missing required 'type' field."] };
  }

  const validTypes = [
    "Point", "MultiPoint", "LineString", "MultiLineString",
    "Polygon", "MultiPolygon", "GeometryCollection",
    "Feature", "FeatureCollection"
  ];

  if (!validTypes.includes(type)) {
    return { valid: false, errors: [`Invalid GeoJSON type: '${type}'.`] };
  }

  // Helper validation for coordinates structure
  const validateCoord = (coord: any, depth: number, path: string): boolean => {
    if (depth === 0) {
      if (!Array.isArray(coord) || coord.length < 2) {
        errors.push(`Coordinates at ${path} must be an array of at least 2 numbers [lon, lat].`);
        return false;
      }
      const [lon, lat] = coord;
      if (typeof lon !== "number" || typeof lat !== "number") {
        errors.push(`Coordinate values at ${path} must be numbers.`);
        return false;
      }
      if (lon < -180.0 || lon > 180.0) {
        errors.push(`Longitude at ${path} must be between -180 and 180. Received: ${lon}`);
      }
      if (lat < -90.0 || lat > 90.0) {
        errors.push(`Latitude at ${path} must be between -90 and 90. Received: ${lat}`);
      }
      return true;
    }

    if (!Array.isArray(coord)) {
      errors.push(`Expected array of coordinates at ${path}.`);
      return false;
    }

    let valid = true;
    for (let i = 0; i < coord.length; i++) {
      if (!validateCoord(coord[i], depth - 1, `${path}[${i}]`)) {
        valid = false;
      }
    }
    return valid;
  };

  switch (type) {
    case "Point":
      validateCoord(json.coordinates, 0, "coordinates");
      break;

    case "MultiPoint":
      validateCoord(json.coordinates, 1, "coordinates");
      break;

    case "LineString":
      if (validateCoord(json.coordinates, 1, "coordinates")) {
        if (json.coordinates.length < 2) {
          errors.push("LineString must contain at least 2 coordinate points.");
        }
      }
      break;

    case "MultiLineString":
      validateCoord(json.coordinates, 2, "coordinates");
      break;

    case "Polygon":
      if (validateCoord(json.coordinates, 2, "coordinates")) {
        // Validate linear ring closure and minimum points
        for (let i = 0; i < json.coordinates.length; i++) {
          const ring = json.coordinates[i];
          if (ring.length < 4) {
            errors.push(`Polygon ring ${i} must contain at least 4 coordinate points.`);
            continue;
          }
          const first = ring[0];
          const last = ring[ring.length - 1];
          if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
            errors.push(`Polygon ring ${i} is not closed. First point ${JSON.stringify(first)} does not match last point ${JSON.stringify(last)}.`);
          }
        }
        // Validate winding order
        errors.push(...validatePolygonWinding(json.coordinates));
      }
      break;

    case "MultiPolygon":
      if (validateCoord(json.coordinates, 3, "coordinates")) {
        for (let p = 0; p < json.coordinates.length; p++) {
          const poly = json.coordinates[p];
          for (let i = 0; i < poly.length; i++) {
            const ring = poly[i];
            if (ring.length < 4) {
              errors.push(`MultiPolygon[${p}] ring ${i} must contain at least 4 coordinate points.`);
              continue;
            }
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
              errors.push(`MultiPolygon[${p}] ring ${i} is not closed.`);
            }
          }
          errors.push(...validatePolygonWinding(poly));
        }
      }
      break;

    case "GeometryCollection":
      if (!Array.isArray(json.geometries)) {
        errors.push("GeometryCollection must have a 'geometries' array field.");
      } else {
        json.geometries.forEach((geom: any, index: number) => {
          const result = validateGeoJSON(geom);
          if (!result.valid) {
            errors.push(...result.errors.map(err => `GeometryCollection[${index}]: ${err}`));
          }
        });
      }
      break;

    case "Feature":
      if (json.geometry !== null) {
        const geomResult = validateGeoJSON(json.geometry);
        if (!geomResult.valid) {
          errors.push(...geomResult.errors.map(err => `Feature.geometry: ${err}`));
        }
      }
      if (json.properties !== null && typeof json.properties !== "object") {
        errors.push("Feature.properties must be a JSON object or null.");
      }
      break;

    case "FeatureCollection":
      if (!Array.isArray(json.features)) {
        errors.push("FeatureCollection must contain a 'features' array field.");
      } else {
        json.features.forEach((feat: any, index: number) => {
          const result = validateGeoJSON(feat);
          if (!result.valid) {
            errors.push(...result.errors.map(err => `FeatureCollection.features[${index}]: ${err}`));
          }
        });
      }
      break;
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Recursively extracts coordinate arrays to compute the bounding box of a GeoJSON object.
 *
 * @param geojson Validated GeoJSON object.
 * @returns Bounding box [minLng, minLat, maxLng, maxLat]
 * @throws Error if no valid coordinates are found.
 */
export function calculateBBOX(geojson: GeoJSONAny): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const processCoord = (lng: number, lat: number) => {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  };

  const processCoordinates = (coords: any, depth: number) => {
    if (depth === 0) {
      processCoord(coords[0], coords[1]);
      return;
    }
    for (let i = 0; i < coords.length; i++) {
      processCoordinates(coords[i], depth - 1);
    }
  };

  const processGeometry = (geometry: GeoJSONGeometry) => {
    if (!geometry) return;
    const type = geometry.type;
    switch (type) {
      case "Point":
        processCoordinates(geometry.coordinates, 0);
        break;
      case "MultiPoint":
      case "LineString":
        processCoordinates(geometry.coordinates, 1);
        break;
      case "MultiLineString":
      case "Polygon":
        processCoordinates(geometry.coordinates, 2);
        break;
      case "MultiPolygon":
        processCoordinates(geometry.coordinates, 3);
        break;
      case "GeometryCollection":
        if (geometry.geometries) {
          geometry.geometries.forEach(processGeometry);
        }
        break;
    }
  };

  const processFeature = (feature: GeoJSONFeature) => {
    if (feature.geometry) {
      processGeometry(feature.geometry);
    }
  };

  const processFeatureCollection = (collection: GeoJSONFeatureCollection) => {
    if (collection.features) {
      collection.features.forEach(processFeature);
    }
  };

  // Perform processing based on type
  if (geojson.type === "FeatureCollection") {
    processFeatureCollection(geojson);
  } else if (geojson.type === "Feature") {
    processFeature(geojson);
  } else {
    processGeometry(geojson);
  }

  if (minLng === Infinity || minLat === Infinity) {
    throw new Error("Unable to calculate bounding box: no coordinates found.");
  }

  return [minLng, minLat, maxLng, maxLat];
}
