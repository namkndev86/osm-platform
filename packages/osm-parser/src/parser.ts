import { XMLParser } from "fast-xml-parser";
import { OSMData, OSMNode, OSMWay, OSMRelation, OSMRelationMember, OSMTags } from "./types.js";

function ensureArray<T>(val: T | T[] | undefined): T[] {
  if (val === undefined) return [];
  return Array.isArray(val) ? val : [val];
}

/**
 * Extracts tags from raw parsed XML elements.
 * OSM XML tags are usually formatted as: <tag k="key" v="value" />
 *
 * @param tagElement Raw tag element(s) from fast-xml-parser
 * @returns Standard key-value string dictionary
 */
function extractTags(tagElement: any): OSMTags {
  const tags: OSMTags = {};
  const tagList = ensureArray(tagElement);
  
  for (const t of tagList) {
    if (t && typeof t === "object" && t.k !== undefined && t.v !== undefined) {
      tags[String(t.k)] = String(t.v);
    }
  }
  
  return tags;
}

/**
 * Parses an OpenStreetMap XML data string and returns indexed maps of
 * nodes, ways, and relations.
 *
 * @param xmlString Raw OSM XML data content
 * @returns Fully populated OSMData collection
 */
export function parseOSMXML(xmlString: string): OSMData {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    allowBooleanAttributes: true
  });

  const parsed = parser.parse(xmlString);
  const osm = parsed.osm;

  const data: OSMData = {
    nodes: new Map(),
    ways: new Map(),
    relations: new Map()
  };

  if (!osm) {
    return data;
  }

  // 1. Parse Nodes
  const nodesList = ensureArray(osm.node);
  for (const n of nodesList) {
    if (n && n.id !== undefined && n.lat !== undefined && n.lon !== undefined) {
      const id = String(n.id);
      const node: OSMNode = {
        type: "node",
        id,
        lat: parseFloat(n.lat),
        lon: parseFloat(n.lon),
        tags: extractTags(n.tag)
      };
      data.nodes.set(id, node);
    }
  }

  // 2. Parse Ways
  const waysList = ensureArray(osm.way);
  for (const w of waysList) {
    if (w && w.id !== undefined) {
      const id = String(w.id);
      const ndList = ensureArray(w.nd);
      const nodeRefs: string[] = [];
      
      for (const nd of ndList) {
        if (nd && nd.ref !== undefined) {
          nodeRefs.push(String(nd.ref));
        }
      }

      const way: OSMWay = {
        type: "way",
        id,
        nodeRefs,
        tags: extractTags(w.tag)
      };
      data.ways.set(id, way);
    }
  }

  // 3. Parse Relations
  const relationsList = ensureArray(osm.relation);
  for (const r of relationsList) {
    if (r && r.id !== undefined) {
      const id = String(r.id);
      const memberList = ensureArray(r.member);
      const members: OSMRelationMember[] = [];

      for (const m of memberList) {
        if (m && m.type !== undefined && m.ref !== undefined) {
          members.push({
            type: m.type as "node" | "way" | "relation",
            ref: String(m.ref),
            role: m.role ? String(m.role) : ""
          });
        }
      }

      const relation: OSMRelation = {
        type: "relation",
        id,
        members,
        tags: extractTags(r.tag)
      };
      data.relations.set(id, relation);
    }
  }

  return data;
}
