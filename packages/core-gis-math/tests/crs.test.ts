import { describe, it, expect } from "vitest";
import { forwardMercator, inverseMercator, MAX_MERCATOR_LATITUDE, EARTH_RADIUS_WGS84 } from "../src/crs.js";

describe("Coordinate Reference System Conversion (EPSG:4326 <-> EPSG:3857)", () => {
  it("should project the origin correctly", () => {
    const origin = { lat: 0.0, lng: 0.0 };
    const projected = forwardMercator(origin);
    
    expect(projected.x).toBeCloseTo(0.0, 7);
    expect(projected.y).toBeCloseTo(0.0, 7);
  });

  it("should project the maximum extent correctly", () => {
    const maxExtent = { lat: MAX_MERCATOR_LATITUDE, lng: 180.0 };
    const projected = forwardMercator(maxExtent);
    
    const expectedLimit = EARTH_RADIUS_WGS84 * Math.PI;
    expect(projected.x).toBeCloseTo(expectedLimit, 4);
    expect(projected.y).toBeCloseTo(expectedLimit, 4);
  });

  it("should round-trip coordinates accurately", () => {
    const point = { lat: 37.7749, lng: -122.4194 }; // San Francisco
    const projected = forwardMercator(point);
    const roundTripped = inverseMercator(projected);

    expect(roundTripped.lat).toBeCloseTo(point.lat, 7);
    expect(roundTripped.lng).toBeCloseTo(point.lng, 7);
  });

  it("should throw errors for invalid coordinates", () => {
    expect(() => forwardMercator({ lat: 95.0, lng: 0.0 })).toThrow();
    expect(() => forwardMercator({ lat: 0.0, lng: -185.0 })).toThrow();
  });
});
