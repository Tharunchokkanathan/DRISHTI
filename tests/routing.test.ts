import { describe, expect, it } from "vitest";
import { georeferenceDetections } from "../src/core/georef.js";
import { SCENARIO_PRESETS } from "../src/core/scenarios.js";
import {
  computePriorityDispatchPlans,
  findAccessibleFacilityRoute,
} from "../src/core/spatialRouting.js";

describe("Spatial Reasoning & Blocked-Road Routing", () => {
  it("reroutes emergency responders around flooded bridge segments", () => {
    const adyar = SCENARIO_PRESETS[0];
    const incident = { lat: 13.0127, lon: 80.2416 }; // Kotturpuram Approach

    const unblocked = findAccessibleFacilityRoute(
      incident,
      adyar.roadGraph,
      adyar.facilities,
      []
    );
    const rerouted = findAccessibleFacilityRoute(
      incident,
      adyar.roadGraph,
      adyar.facilities,
      ["edge-kottur-bridge"]
    );

    expect(unblocked.reachable).toBe(true);
    expect(rerouted.reachable).toBe(true);
    expect(rerouted.usedEdgeIds).not.toContain("edge-kottur-bridge");
    expect(rerouted.distanceM).toBeGreaterThan(unblocked.distanceM);
    expect(rerouted.detourFactor).toBeGreaterThan(1.0);
  });

  it("identifies airlift/boat fallback when all ground corridors into a sector are cut off", () => {
    const ennore = SCENARIO_PRESETS[1];
    const cutOff = findAccessibleFacilityRoute(
      { lat: 13.213, lon: 80.3215 },
      ennore.roadGraph,
      ennore.facilities,
      ["edge-express-causeway", "edge-thermal-creek"]
    );

    expect(cutOff.reachable).toBe(false);
    expect(cutOff.explanation).toContain("Airlift / rescue boat insertion required");
    expect(cutOff.distanceM).toBeGreaterThan(0);
  });

  it("ranks high-exposure stranded survivor zones above intact zones", () => {
    const velachery = SCENARIO_PRESETS[2];
    const georefed = georeferenceDetections(
      velachery.detections,
      velachery.telemetry
    );
    const plans = computePriorityDispatchPlans(
      georefed,
      velachery.roadGraph,
      velachery.facilities,
      ["edge-vel-subway"]
    );

    expect(plans.length).toBeGreaterThan(0);
    expect(plans[0].priorityRank).toBe(1);
    expect(plans[0].priorityScore).toBeGreaterThanOrEqual(
      plans[plans.length - 1].priorityScore
    );
    expect(plans[0].resources.rescueBoats).toBeGreaterThanOrEqual(1);
    expect(plans[0].evidenceIds.length).toBeGreaterThan(0);
  });
});
