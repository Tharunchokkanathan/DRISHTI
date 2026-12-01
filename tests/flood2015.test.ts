import { describe, expect, it } from "vitest";
import {
  CHENNAI_2015_FLOOD_TIMELINE,
  deriveBlockedEdgesFromDischarge,
} from "../src/core/chennaiFlood2015.js";
import { SCENARIO_PRESETS } from "../src/core/scenarios.js";
import { createApiApp } from "../src/server/app.js";

describe("2015 Chennai Flood Replay & Live Open-Meteo Endpoint", () => {
  it("contains real Dec 2015 peak river discharge on 2015-12-02 and trips flood blockages accurately", () => {
    const peak = CHENNAI_2015_FLOOD_TIMELINE.find((p) => p.date === "2015-12-02");
    expect(peak).toBeDefined();
    expect(peak!.glofasDischargeM3s).toBeCloseTo(269.4, 1);

    const adyarEdges = SCENARIO_PRESETS[0].roadGraph.edges;
    expect(deriveBlockedEdgesFromDischarge(adyarEdges, 11.05)).toHaveLength(0);
    expect(deriveBlockedEdgesFromDischarge(adyarEdges, 172.78)).toContain(
      "edge-kottur-bridge"
    );
  });

  it("serves GET /api/env/chennai cleanly with 2015 timeline and live/fallback weather", async () => {
    const app = createApiApp();
    const res = await app.request("/api/env/chennai?lat=13.0124&lon=80.2412");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      live: { source: string; riverDischargeM3s: number; recommendedSensor: string };
      historical2015: Array<{ date: string; glofasDischargeM3s: number }>;
    };
    expect(body.historical2015).toHaveLength(9);
    expect(body.live.riverDischargeM3s).toBeGreaterThanOrEqual(0);
    expect(body.live.recommendedSensor.length).toBeGreaterThan(5);
  });
});
