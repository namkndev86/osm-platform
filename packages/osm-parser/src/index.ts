export {
  type OSMTags,
  type OSMNode,
  type OSMWay,
  type OSMRelationMember,
  type OSMRelation,
  type OSMElement,
  type OSMData
} from "./types.js";

export { parseOSMXML } from "./parser.js";

export {
  type GeoJSONFeature,
  stitchSegments,
  assemblePoint,
  assembleLineString,
  assemblePolygon,
  assembleMultipolygon
} from "./assembler.js";
