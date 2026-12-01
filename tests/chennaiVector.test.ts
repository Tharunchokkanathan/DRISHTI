import { describe, expect, it } from "vitest";
import { CHENNAI_VECTOR_LAYERS } from "../src/core/chennaiVector.js";

describe("Offline Chennai Hydrological & Coastal Vectors", () => {
  it("provides valid WGS84 coordinates across coastline, Adyar, Ennore, and Pallikaranai", () => {
    const layers = Object.values(CHENNAI_VECTOR_LAYERS);
    expect(layers).toHaveLength(4);
    for (const pts of layers) {
      expect(pts.length).toBeGreaterThanOrEqual(5);
      for (const p of pts) {
        expect(p.lat).toBeGreaterThan(12.8);
        expect(p.lat).toBeLessThan(13.4);
        expect(p.lon).toBeGreaterThan(80.1);
        expect(p.lon).toBeLessThan(80.4);
      }
    }
  });
});
