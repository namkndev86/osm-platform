import { OSMData, OSMNode, OSMWay } from "./types.js";
import { calculateWindingOrder, Position } from "@osm-platform/core-gis-math";

export interface GeoJSONFeature {
  type: "Feature";
  id: string;
  properties: Record<string, string>;
  geometry: {
    type: "Point" | "LineString" | "Polygon" | "MultiPolygon";
    coordinates: any;
  };
}

interface Path {
  nodeIds: string[];
  coords: Position[];
}

/**
 * Stitches discontinuous way segments sharing start/end nodes into closed coordinate rings.
 * Handles reverse segment ordering and merges paths until loops are closed.
 *
 * @param ways List of OSM ways to stitch
 * @param nodes Map of parsed OSM nodes
 * @returns An array of closed coordinate rings
 */
export function stitchSegments(ways: OSMWay[], nodes: Map<string, OSMNode>): Position[][] {
  const activePaths: Path[] = [];
  const closedRings: Position[][] = [];

  for (const way of ways) {
    if (way.nodeRefs.length < 2) continue;

    const coords: Position[] = [];
    const nodeIds: string[] = [];
    let valid = true;

    for (const ref of way.nodeRefs) {
      const node = nodes.get(ref);
      if (!node) {
        valid = false;
        break; // Incomplete topology
      }
      coords.push([node.lon, node.lat]);
      nodeIds.push(node.id);
    }

    if (!valid) continue;

    let currentPath: Path = { nodeIds, coords };
    let merged = false;

    // Try to merge currentPath with any existing active path
    for (let i = 0; i < activePaths.length; i++) {
      const other = activePaths[i]!;
      const otherStart = other.nodeIds[0]!;
      const otherEnd = other.nodeIds[other.nodeIds.length - 1]!;
      const currStart = currentPath.nodeIds[0]!;
      const currEnd = currentPath.nodeIds[currentPath.nodeIds.length - 1]!;

      if (otherEnd === currStart) {
        other.nodeIds.push(...currentPath.nodeIds.slice(1));
        other.coords.push(...currentPath.coords.slice(1));
        currentPath = other;
        activePaths.splice(i, 1);
        merged = true;
        break;
      } else if (otherEnd === currEnd) {
        const revNodeIds = [...currentPath.nodeIds].reverse();
        const revCoords = [...currentPath.coords].reverse();
        other.nodeIds.push(...revNodeIds.slice(1));
        other.coords.push(...revCoords.slice(1));
        currentPath = other;
        activePaths.splice(i, 1);
        merged = true;
        break;
      } else if (otherStart === currEnd) {
        other.nodeIds.unshift(...currentPath.nodeIds.slice(0, -1));
        other.coords.unshift(...currentPath.coords.slice(0, -1));
        currentPath = other;
        activePaths.splice(i, 1);
        merged = true;
        break;
      } else if (otherStart === currStart) {
        const revNodeIds = [...currentPath.nodeIds].reverse();
        const revCoords = [...currentPath.coords].reverse();
        other.nodeIds.unshift(...revNodeIds.slice(0, -1));
        other.coords.unshift(...revCoords.slice(0, -1));
        currentPath = other;
        activePaths.splice(i, 1);
        merged = true;
        break;
      }
    }

    if (merged) {
      const startNode = currentPath.nodeIds[0]!;
      const endNode = currentPath.nodeIds[currentPath.nodeIds.length - 1]!;
      if (startNode === endNode && currentPath.nodeIds.length >= 4) {
        closedRings.push(currentPath.coords);
      } else {
        activePaths.push(currentPath);
      }
    } else {
      const startNode = currentPath.nodeIds[0]!;
      const endNode = currentPath.nodeIds[currentPath.nodeIds.length - 1]!;
      if (startNode === endNode && currentPath.nodeIds.length >= 4) {
        closedRings.push(currentPath.coords);
      } else {
        activePaths.push(currentPath);
      }
    }
  }

  // Iteratively merge remaining open paths with each other
  let changed = true;
  while (changed) {
    changed = false;
    outerLoop:
    for (let i = 0; i < activePaths.length; i++) {
      const p1 = activePaths[i]!;
      const p1Start = p1.nodeIds[0]!;
      const p1End = p1.nodeIds[p1.nodeIds.length - 1]!;

      for (let j = i + 1; j < activePaths.length; j++) {
        const p2 = activePaths[j]!;
        const p2Start = p2.nodeIds[0]!;
        const p2End = p2.nodeIds[p2.nodeIds.length - 1]!;

        if (p1End === p2Start) {
          p1.nodeIds.push(...p2.nodeIds.slice(1));
          p1.coords.push(...p2.coords.slice(1));
          activePaths.splice(j, 1);
          changed = true;
          break outerLoop;
        } else if (p1End === p2End) {
          const revNodeIds = [...p2.nodeIds].reverse();
          const revCoords = [...p2.coords].reverse();
          p1.nodeIds.push(...revNodeIds.slice(1));
          p1.coords.push(...revCoords.slice(1));
          activePaths.splice(j, 1);
          changed = true;
          break outerLoop;
        } else if (p1Start === p2End) {
          p1.nodeIds.unshift(...p2.nodeIds.slice(0, -1));
          p1.coords.unshift(...p2.coords.slice(0, -1));
          activePaths.splice(j, 1);
          changed = true;
          break outerLoop;
        } else if (p1Start === p2Start) {
          const revNodeIds = [...p2.nodeIds].reverse();
          const revCoords = [...p2.coords].reverse();
          p1.nodeIds.unshift(...revNodeIds.slice(0, -1));
          p1.coords.unshift(...revCoords.slice(0, -1));
          activePaths.splice(j, 1);
          changed = true;
          break outerLoop;
        }
      }
    }

    // Move any newly closed paths to closedRings
    for (let i = activePaths.length - 1; i >= 0; i--) {
      const path = activePaths[i]!;
      const startNode = path.nodeIds[0]!;
      const endNode = path.nodeIds[path.nodeIds.length - 1]!;
      if (startNode === endNode && path.nodeIds.length >= 4) {
        closedRings.push(path.coords);
        activePaths.splice(i, 1);
        changed = true;
      }
    }
  }

  return closedRings;
}

/**
 * Assembles a simple Node into a Point Feature.
 */
export function assemblePoint(nodeId: string, osmData: OSMData): GeoJSONFeature {
  const node = osmData.nodes.get(nodeId);
  if (!node) {
    throw new Error(`Node with id ${nodeId} not found in dataset.`);
  }

  return {
    type: "Feature",
    id: `node/${node.id}`,
    properties: { ...node.tags },
    geometry: {
      type: "Point",
      coordinates: [node.lon, node.lat]
    }
  };
}

/**
 * Assembles a Way into a LineString Feature.
 */
export function assembleLineString(wayId: string, osmData: OSMData): GeoJSONFeature {
  const way = osmData.ways.get(wayId);
  if (!way) {
    throw new Error(`Way with id ${wayId} not found in dataset.`);
  }

  const coordinates: Position[] = [];
  for (const ref of way.nodeRefs) {
    const node = osmData.nodes.get(ref);
    if (!node) {
      throw new Error(`Way ${wayId} references missing node ${ref}.`);
    }
    coordinates.push([node.lon, node.lat]);
  }

  return {
    type: "Feature",
    id: `way/${way.id}`,
    properties: { ...way.tags },
    geometry: {
      type: "LineString",
      coordinates
    }
  };
}

/**
 * Assembles a closed Way into a Polygon Feature, enforcing CCW winding order.
 */
export function assemblePolygon(wayId: string, osmData: OSMData): GeoJSONFeature {
  const way = osmData.ways.get(wayId);
  if (!way) {
    throw new Error(`Way with id ${wayId} not found in dataset.`);
  }

  const n = way.nodeRefs.length;
  if (n < 4) {
    throw new Error(`Way ${wayId} has too few coordinates to form a polygon.`);
  }

  if (way.nodeRefs[0] !== way.nodeRefs[n - 1]) {
    throw new Error(`Way ${wayId} is not a closed loop.`);
  }

  const ring: Position[] = [];
  for (const ref of way.nodeRefs) {
    const node = osmData.nodes.get(ref);
    if (!node) {
      throw new Error(`Way ${wayId} references missing node ${ref}.`);
    }
    ring.push([node.lon, node.lat]);
  }

  // Enforce CCW outer ring winding order
  if (calculateWindingOrder(ring) === "CW") {
    ring.reverse();
  }

  return {
    type: "Feature",
    id: `way/${way.id}`,
    properties: { ...way.tags },
    geometry: {
      type: "Polygon",
      coordinates: [ring]
    }
  };
}

/**
 * Assembles a Multipolygon Relation into a Polygon/MultiPolygon Feature.
 * Segments are stitched, and winding orders are corrected.
 */
export function assembleMultipolygon(relationId: string, osmData: OSMData): GeoJSONFeature {
  const relation = osmData.relations.get(relationId);
  if (!relation) {
    throw new Error(`Relation with id ${relationId} not found.`);
  }

  if (relation.tags.type !== "multipolygon" && relation.tags.type !== "boundary") {
    throw new Error(`Relation ${relationId} is not a multipolygon type.`);
  }

  // 1. Separate ways by roles
  const outerWays: OSMWay[] = [];
  const innerWays: OSMWay[] = [];

  for (const member of relation.members) {
    if (member.type === "way") {
      const way = osmData.ways.get(member.ref);
      if (way) {
        if (member.role === "outer" || member.role === "") {
          outerWays.push(way);
        } else if (member.role === "inner") {
          innerWays.push(way);
        }
      }
    }
  }

  // 2. Stitch ways
  const outerRings = stitchSegments(outerWays, osmData.nodes);
  const innerRings = stitchSegments(innerWays, osmData.nodes);

  if (outerRings.length === 0) {
    throw new Error(`Multipolygon relation ${relationId} has no valid outer boundary.`);
  }

  // 3. Enforce Winding Orders (CCW outer, CW inner)
  for (const ring of outerRings) {
    if (calculateWindingOrder(ring) === "CW") {
      ring.reverse();
    }
  }
  for (const ring of innerRings) {
    if (calculateWindingOrder(ring) === "CCW") {
      ring.reverse();
    }
  }

  // 4. Assemble output coordinates structure.
  // In OSM, if there is a single outer ring, we can structure it as a Polygon Feature.
  // If there are multiple outer rings, it's a MultiPolygon.
  // For safety and consistency, we can structure everything as a MultiPolygon or structure
  // polygon holes correctly by placing holes inside their corresponding outer boundary.
  // To be mathematically complete, let's write a simple containment checker,
  // or structure as a MultiPolygon where each polygon is [outer, ...innersInsideIt].
  // If there is only one outer ring, the output is a single Polygon containing [outer, ...inners].
  if (outerRings.length === 1) {
    const coords = [outerRings[0]!, ...innerRings];
    return {
      type: "Feature",
      id: `relation/${relation.id}`,
      properties: { ...relation.tags },
      geometry: {
        type: "Polygon",
        coordinates: coords
      }
    };
  } else {
    // MultiPolygon: we must associate each inner ring with its matching outer ring.
    // For a learning project, we can do a simple point-in-polygon check.
    // If we assume a simple case, we can just group inner rings inside the first outer ring
    // if there's no complex containment, or build a simple point-in-polygon checker.
    // Let's implement a simple ray-casting point-in-polygon helper to determine nesting.
    const isPointInPolygon = (point: Position, polygon: Position[]): boolean => {
      const x = point[0];
      const y = point[1];
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i]![0];
        const yi = polygon[i]![1];
        const xj = polygon[j]![0];
        const yj = polygon[j]![1];

        const intersect = ((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    };

    const multipolygonCoords: Position[][][] = outerRings.map(outer => [outer]);
    
    for (const inner of innerRings) {
      if (inner.length === 0) continue;
      const testPoint = inner[0]!;
      // Find which outer ring contains this inner ring
      let matchedIndex = 0;
      for (let i = 0; i < outerRings.length; i++) {
        if (isPointInPolygon(testPoint, outerRings[i]!)) {
          matchedIndex = i;
          break;
        }
      }
      multipolygonCoords[matchedIndex]?.push(inner);
    }

    return {
      type: "Feature",
      id: `relation/${relation.id}`,
      properties: { ...relation.tags },
      geometry: {
        type: "MultiPolygon",
        coordinates: multipolygonCoords
      }
    };
  }
}
