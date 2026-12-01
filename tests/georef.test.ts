import { describe, expect, it } from "vitest";
import {
  enuOffsetToGeo,
  evaluateGeorefAccuracy,
  georeferenceDetections,
  haversineMeters,
  projectGroundToPixel,
  projectPixelToGround,
} from "../src/core/georef.js";
import { SCENARIO_PRESETS } from "../src/core/scenarios.js";
import type { UavTelemetry } from "../src/core/types.js";

const nadirTelemetry: UavTelemetry = {
  timestampIso: "2026-12-01T08:00:00Z",
  gnss: {
    lat: 13.0124,
    lon: 80.2412,
    altitudeAGL_m: 100,
    horizontalAccuracyM: 1.5,
  },
  orientation: {
    yawDeg: 0,
    pitchDeg: -90,
    rollDeg: 0,
  },
  intrinsics: {
    focalLengthMm: 24,
    sensorWidthMm: 36,
    sensorHeightMm: 24,
    imageWidthPx: 1920,
    imageHeightPx: 1080,
  },
};

describe("3D Pinhole Camera Georeferencing Engine", () => {
  it("projects the optical center at nadir directly beneath the UAV GNSS position", () => {
    const res = projectPixelToGround(960, 540, nadirTelemetry);
    const drift = haversineMeters(res.coord, {
      lat: nadirTelemetry.gnss.lat,
      lon: nadirTelemetry.gnss.lon,
    });
    expect(drift).toBeLessThan(0.5);
    expect(res.slantRangeM).toBeCloseTo(100, 1);
  });

  it("projects 45-degree oblique pitch forward along North yaw to ~1x altitude north", () => {
    const oblique: UavTelemetry = {
      ...nadirTelemetry,
      orientation: { yawDeg: 0, pitchDeg: -45, rollDeg: 0 },
    };
    const res = projectPixelToGround(960, 540, oblique);
    expect(res.northOffsetM).toBeCloseTo(100, 1);
    expect(Math.abs(res.eastOffsetM)).toBeLessThan(0.5);
  });

  it("rotates oblique forward ray accurately when UAV faces East (yaw=90)", () => {
    const obliqueEast: UavTelemetry = {
      ...nadirTelemetry,
      orientation: { yawDeg: 90, pitchDeg: -45, rollDeg: 0 },
    };
    const res = projectPixelToGround(960, 540, obliqueEast);
    expect(res.eastOffsetM).toBeCloseTo(100, 1);
    expect(Math.abs(res.northOffsetM)).toBeLessThan(0.5);
  });

  it("round-trips ground -> pixel -> ground within 0.25 metres even with roll and pitch", () => {
    const complexTelemetry: UavTelemetry = {
      ...nadirTelemetry,
      orientation: { yawDeg: 132, pitchDeg: -60, rollDeg: 3.5 },
    };
    const target = enuOffsetToGeo(
      { lat: complexTelemetry.gnss.lat, lon: complexTelemetry.gnss.lon },
      28,
      -42
    );
    const px = projectGroundToPixel(target, complexTelemetry);
    const back = projectPixelToGround(px.uPx, px.vPx, complexTelemetry);
    expect(haversineMeters(target, back.coord)).toBeLessThan(0.25);
  });

  it("passes the <= 10m Mean Positional Error deliverable across all built-in disaster scenarios", () => {
    for (const scenario of SCENARIO_PRESETS) {
      const report = evaluateGeorefAccuracy(
        scenario.groundControlPoints,
        scenario.telemetry,
        10.0
      );
      expect(report.sampleCount).toBeGreaterThanOrEqual(4);
      expect(report.meanPositionalErrorM).toBeLessThanOrEqual(10.0);
      expect(report.passesTarget).toBe(true);
    }
  });

  it("detects when large calibration bias causes Mean Positional Error to exceed 10m", () => {
    const scenario = SCENARIO_PRESETS[0];
    const miscalibrated: UavTelemetry = {
      ...scenario.telemetry,
      orientation: {
        ...scenario.telemetry.orientation,
        pitchDeg: scenario.telemetry.orientation.pitchDeg + 15,
      },
    };
    const report = evaluateGeorefAccuracy(
      scenario.groundControlPoints,
      miscalibrated,
      10.0
    );
    expect(report.meanPositionalErrorM).toBeGreaterThan(10.0);
    expect(report.passesTarget).toBe(false);
  });

  it("georeferences normalized bounding boxes with footprint area and uncertainty", () => {
    const scenario = SCENARIO_PRESETS[0];
    const output = georeferenceDetections(scenario.detections, scenario.telemetry);
    expect(output).toHaveLength(scenario.detections.length);
    for (const det of output) {
      expect(det.groundCoord.lat).toBeGreaterThan(12.8);
      expect(det.groundCoord.lon).toBeGreaterThan(80.0);
      expect(det.groundFootprintM2).toBeGreaterThan(0);
      expect(det.positionalUncertaintyM).toBeGreaterThan(0);
    }
  });
});
