import { describe, expect, it } from "vitest";
import {
  buildLocalMissionState,
  mergeTelemetry,
  retrackGcpsForTelemetry,
} from "../src/core/missionBuilder.js";
import { getScenarioById } from "../src/core/scenarios.js";

describe("Shared Mission Builder Pipeline", () => {
  it("merges partial telemetry overrides cleanly without mutating base scenario", () => {
    const base = getScenarioById("adyar-surge").telemetry;
    const merged = mergeTelemetry(base, {
      gnss: { altitudeAGL_m: 150 },
      orientation: { yawDeg: 45 },
    });

    expect(merged.gnss.altitudeAGL_m).toBe(150);
    expect(merged.gnss.lat).toBe(base.gnss.lat);
    expect(merged.orientation.yawDeg).toBe(45);
    expect(base.gnss.altitudeAGL_m).not.toBe(150);
  });

  it("retracks moving GCPs within <= 10m MPE target tolerance", () => {
    const scenario = getScenarioById("ennore-surge");
    const drifted = mergeTelemetry(scenario.telemetry, {
      gnss: { lat: scenario.telemetry.gnss.lat + 0.0003 },
    });
    const trackedGcps = retrackGcpsForTelemetry(scenario.groundControlPoints, drifted);
    const state = buildLocalMissionState(scenario.id, drifted, [], [], true);

    expect(trackedGcps).toHaveLength(scenario.groundControlPoints.length);
    expect(state.accuracyReport.passesTarget).toBe(true);
    expect(state.agentTrace).toHaveLength(5);
  });
});
