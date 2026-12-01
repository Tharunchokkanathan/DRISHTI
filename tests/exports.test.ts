import { describe, expect, it } from "vitest";
import {
  detectionsToCsv,
  detectionsToGeoJson,
  sanitizeCsvCell,
} from "../src/core/exports.js";
import { georeferenceDetections } from "../src/core/georef.js";
import { SCENARIO_PRESETS } from "../src/core/scenarios.js";

describe("GeoJSON & Injection-Safe CSV Exporters", () => {
  it("produces a valid RFC-7946 GeoJSON FeatureCollection with [lon, lat] ordering", () => {
    const scenario = SCENARIO_PRESETS[0];
    const georefed = georeferenceDetections(
      scenario.detections,
      scenario.telemetry
    );
    const geojson = detectionsToGeoJson(georefed, "2026-12-01T10:00:00Z");

    expect(geojson.type).toBe("FeatureCollection");
    expect(geojson.features).toHaveLength(georefed.length);
    const first = geojson.features[0];
    expect(first.geometry.type).toBe("Point");
    expect(first.geometry.coordinates[0]).toBe(georefed[0].groundCoord.lon);
    expect(first.geometry.coordinates[1]).toBe(georefed[0].groundCoord.lat);
    expect(first.properties.timestampIso).toBe(scenario.telemetry.timestampIso);
  });

  it("neutralizes spreadsheet formula injection characters in CSV output", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe(`"'=CMD('calc')"`);
    expect(sanitizeCsvCell("+SUM(A1:A2)")).toBe(`"'+SUM(A1:A2)"`);
    expect(sanitizeCsvCell("-10")).toBe(`"'-10"`);
    expect(sanitizeCsvCell(`hello "world"`)).toBe(`"hello ""world"""`);
  });

  it("includes required detection fields as CSV columns", () => {
    const scenario = SCENARIO_PRESETS[0];
    const georefed = georeferenceDetections(
      scenario.detections,
      scenario.telemetry
    );
    const csv = detectionsToCsv(georefed);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("object_class,label,confidence");
    expect(lines[0]).toContain("lat,lon");
    expect(lines).toHaveLength(georefed.length + 1);
  });
});
