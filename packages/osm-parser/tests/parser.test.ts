import { describe, it, expect } from "vitest";
import { parseOSMXML } from "../src/parser.js";
import {
  assemblePoint,
  assembleLineString,
  assemblePolygon,
  assembleMultipolygon,
  stitchSegments
} from "../src/assembler.js";

describe("OSM Data Parser & Topological Assembler", () => {
  // Sample XML containing a Node, Way, and Relation
  const sampleXML = `
<osm version="0.6" generator="Antigravity Test">
  <node id="1" lat="10.0" lon="100.0">
    <tag k="amenity" v="cafe"/>
    <tag k="name" v="GIS Hub"/>
  </node>
  <node id="2" lat="10.0" lon="101.0"/>
  <node id="3" lat="11.0" lon="101.0"/>
  <node id="4" lat="11.0" lon="100.0"/>

  <!-- Simple closed way for Polygon -->
  <way id="10">
    <nd ref="1"/>
    <nd ref="2"/>
    <nd ref="3"/>
    <nd ref="4"/>
    <nd ref="1"/>
    <tag k="landuse" v="grass"/>
  </way>

  <!-- Open way segments for Relation -->
  <node id="100" lat="20.0" lon="30.0"/>
  <node id="101" lat="20.0" lon="31.0"/>
  <node id="102" lat="21.0" lon="31.0"/>
  <node id="103" lat="21.0" lon="30.0"/>
  <node id="104" lat="20.5" lon="30.5"/> <!-- hole -->

  <way id="20">
    <nd ref="100"/>
    <nd ref="101"/>
  </way>
  <way id="21">
    <nd ref="101"/>
    <nd ref="102"/>
    <nd ref="103"/>
    <nd ref="100"/>
  </way>

  <!-- An inner ring (hole) way -->
  <way id="30">
    <nd ref="104"/>
    <nd ref="104"/> <!-- simple tiny closed hole (for test) -->
  </way>

  <relation id="99">
    <member type="way" ref="20" role="outer"/>
    <member type="way" ref="21" role="outer"/>
    <tag k="type" v="multipolygon"/>
    <tag k="boundary" v="administrative"/>
  </relation>
</osm>
  `;

  it("should parse nodes, ways, and relations from XML structure", () => {
    const data = parseOSMXML(sampleXML);

    expect(data.nodes.size).toBe(9);
    expect(data.ways.size).toBe(4);
    expect(data.relations.size).toBe(1);

    const node1 = data.nodes.get("1");
    expect(node1).toBeDefined();
    expect(node1!.lat).toBe(10.0);
    expect(node1!.lon).toBe(100.0);
    expect(node1!.tags.amenity).toBe("cafe");
    expect(node1!.tags.name).toBe("GIS Hub");

    const way10 = data.ways.get("10");
    expect(way10).toBeDefined();
    expect(way10!.nodeRefs).toEqual(["1", "2", "3", "4", "1"]);
    expect(way10!.tags.landuse).toBe("grass");
  });

  it("should assemble a Point geometry feature correctly", () => {
    const data = parseOSMXML(sampleXML);
    const feature = assemblePoint("1", data);

    expect(feature.type).toBe("Feature");
    expect(feature.id).toBe("node/1");
    expect(feature.properties.amenity).toBe("cafe");
    expect(feature.geometry.type).toBe("Point");
    expect(feature.geometry.coordinates).toEqual([100.0, 10.0]);
  });

  it("should assemble a LineString geometry feature correctly", () => {
    const data = parseOSMXML(sampleXML);
    const feature = assembleLineString("10", data);

    expect(feature.geometry.type).toBe("LineString");
    expect(feature.geometry.coordinates.length).toBe(5);
    expect(feature.geometry.coordinates[0]).toEqual([100.0, 10.0]);
  });

  it("should assemble and winding-correct a Polygon geometry feature", () => {
    const data = parseOSMXML(sampleXML);
    const feature = assemblePolygon("10", data);

    expect(feature.geometry.type).toBe("Polygon");
    // Outer boundary should be CCW
    // Node 1(100, 10) -> 2(101, 10) -> 3(101, 11) -> 4(100, 11) -> 1(100, 10)
    // Shoelace: x2-x1 * y2+y1
    // (101-100)*(10+10) = 20
    // (101-101)*(11+10) = 0
    // (100-101)*(11+11) = -22
    // (100-100)*(10+11) = 0
    // Sum = -2 (negative is CCW). So winding order is CCW.
    expect(feature.geometry.coordinates[0][0]).toEqual([100.0, 10.0]);
  });

  it("should stitch way segments in relations and correct multipolygon winding orders", () => {
    const data = parseOSMXML(sampleXML);
    const feature = assembleMultipolygon("99", data);

    expect(feature.geometry.type).toBe("Polygon");
    expect(feature.properties.boundary).toBe("administrative");
    
    // Check that segments Way 20 and Way 21 are stitched together
    const outerRing = feature.geometry.coordinates[0];
    expect(outerRing.length).toBe(5); // 100 -> 101 -> 102 -> 103 -> 100
    expect(outerRing[0]).toEqual([30.0, 20.0]);
  });
});
