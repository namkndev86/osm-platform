import { describe, it, expect } from "vitest";
import { calculateHaversineDistance, calculateVincentyDistance } from "../src/distance.js";

describe("Distance Calculations (Haversine & Vincenty)", () => {
  const sf = { lat: 37.7749, lng: -122.4194 };
  const ny = { lat: 40.7128, lng: -74.0060 };

  it("should return zero distance for identical coordinates", () => {
    const hav = calculateHaversineDistance(sf, sf);
    const vin = calculateVincentyDistance(sf, sf);

    expect(hav).toBe(0.0);
    expect(vin.distance).toBe(0.0);
    expect(vin.converged).toBe(true);
    expect(vin.method).toBe("Vincenty");
  });

  it("should calculate correct distance between SF and NY", () => {
    const havDistance = calculateHaversineDistance(sf, ny);
    const vinResult = calculateVincentyDistance(sf, ny);

    // Vincenty ellipsoidal distance SF -> NY is ~4,139,145.5 meters
    expect(vinResult.distance).toBeCloseTo(4139145, 0);
    expect(vinResult.converged).toBe(true);
    expect(vinResult.method).toBe("Vincenty");

    // Haversine spherical distance on R=6371008.8m is ~4,129,091.9 meters
    expect(havDistance).toBeCloseTo(4129092, 0);
  });

  it("should gracefully fallback to Haversine for antipodal coordinates", () => {
    const p1 = { lat: 0.0, lng: 0.0 };
    const p2 = { lat: 0.0, lng: 180.0 }; // Antipodal

    const vinResult = calculateVincentyDistance(p1, p2, { maxIterations: 10 });
    expect(vinResult.converged).toBe(false);
    expect(vinResult.method).toBe("HaversineFallback");
    expect(vinResult.distance).toBeGreaterThan(20000000); // Near semi-circumference
  });
});
