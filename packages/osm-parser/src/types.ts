export interface OSMTags {
  [key: string]: string;
}

export interface OSMNode {
  type: "node";
  id: string;
  lat: number;
  lon: number;
  tags: OSMTags;
}

export interface OSMWay {
  type: "way";
  id: string;
  nodeRefs: string[];
  tags: OSMTags;
}

export interface OSMRelationMember {
  type: "node" | "way" | "relation";
  ref: string;
  role: string;
}

export interface OSMRelation {
  type: "relation";
  id: string;
  members: OSMRelationMember[];
  tags: OSMTags;
}

export type OSMElement = OSMNode | OSMWay | OSMRelation;

export interface OSMData {
  nodes: Map<string, OSMNode>;
  ways: Map<string, OSMWay>;
  relations: Map<string, OSMRelation>;
}
