import { describe, it, expect } from "vitest";
import {
  calculateWindingOrder,
  validateGeoJSON,
  calculateBBOX,
  Position
} from "../src/geojson.js";

describe("GeoJSON Winding Order & Geometries Validation", () => {
  // Triangle wound Counter-Clockwise (Exterior / Outer Ring)
  const ccwRing: Position[] = [
    [0.0, 0.0],
    [1.0, 0.0],
    [0.0, 1.0],
    [0.0, 0.0]
  ];

  // Triangle wound Clockwise (Interior / Inner Hole)
  const cwRing: Position[] = [
    [0.0, 0.0],
    [0.0, 1.0],
    [1.0, 0.0],
    [0.0, 0.0]
  ];

  it("should calculate winding order correctly", () => {
    expect(calculateWindingOrder(ccwRing)).toBe("CCW");
    expect(calculateWindingOrder(cwRing)).toBe("CW");
  });

  it("should validate GeoJSON structures correctly", () => {
    // Valid Point
    const validPoint = { type: "Point", coordinates: [12.5, 55.6] };
    expect(validateGeoJSON(validPoint).valid).toBe(true);

    // Invalid Point (Out of range latitude)
    const invalidPoint = { type: "Point", coordinates: [12.5, 95.0] };
    const resPoint = validateGeoJSON(invalidPoint);
    expect(resPoint.valid).toBe(false);
    expect(resPoint.errors[0]).toContain("Latitude");

    // Valid Polygon (Exterior ring CCW, no holes)
    const validPoly = {
      type: "Polygon",
      coordinates: [ccwRing]
    };
    expect(validateGeoJSON(validPoly).valid).toBe(true);

    // Invalid Polygon (Winding order wrong - outer ring is CW)
    const invalidPoly = {
      type: "Polygon",
      coordinates: [cwRing]
    };
    const resPoly = validateGeoJSON(invalidPoly);
    expect(resPoly.valid).toBe(false);
    expect(resPoly.errors[0]).toContain("Exterior ring");
  });

  it("should calculate bounding boxes correctly", () => {
    const point = { type: "Point", coordinates: [10.0, 20.0] };
    expect(calculateBBOX(point)).toEqual([10.0, 20.0, 10.0, 20.0]);

    const polygon = {
      type: "Polygon",
      coordinates: [
        [
          [0.0, 0.0],
          [10.0, 0.0],
          [10.0, 10.0],
          [0.0, 10.0],
          [0.0, 0.0]
        ]
      ]
    };
    expect(calculateBBOX(polygon)).toEqual([0.0, 0.0, 10.0, 10.0]);
  });
});
