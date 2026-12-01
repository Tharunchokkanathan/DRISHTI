import { describe, expect, it } from "vitest";
import { evaluateResponderDecision } from "../src/core/contextAssistant.js";
import { createApiApp } from "../src/server/app.js";

describe("Context-Aware Responder Assistant Logic & API", () => {
  it("reroutes heavy 10T fire trucks during high river discharge while allowing inflatable boats", () => {
    const heavyTruck = evaluateResponderDecision({
      scenarioId: "adyar-surge",
      persona: "ambulance_medical",
      vehicleClearance: "heavy_truck_10t",
      question: "Is our corridor safe right now?",
      riverDischargeM3s: 269.4,
      cloudCoverPct: 98,
      blockedEdgeIds: ["e-adyar-kottur"],
    });

    expect(heavyTruck.verdictBadge).toBe("REROUTE");
    expect(heavyTruck.sensorDirective).toContain("SAR Radar");

    const boatRescue = evaluateResponderDecision({
      scenarioId: "adyar-surge",
      persona: "ndrf_rescue",
      vehicleClearance: "rescue_boat",
      question: "Deploy rescue boats?",
      riverDischargeM3s: 269.4,
      cloudCoverPct: 98,
      blockedEdgeIds: ["e-adyar-kottur"],
    });

    expect(boatRescue.verdictBadge).toBe("CAUTION");
  });

  it("adapts explanation specifically to GIS analyst accuracy & cloud cover queries", () => {
    const sarCheck = evaluateResponderDecision({
      scenarioId: "velachery-flash",
      persona: "gis_analyst",
      vehicleClearance: "ambulance_4x4",
      question: "Verify <=10m georeferencing accuracy",
      riverDischargeM3s: 12.4,
      cloudCoverPct: 24,
      blockedEdgeIds: [],
    });

    expect(sarCheck.headline).toContain("<= 10m");
    expect(sarCheck.sensorDirective).toContain("Optical EO");
  });

  it("serves POST /api/assistant/ask with context validation", async () => {
    const app = createApiApp();
    const res = await app.request("/api/assistant/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: "adyar-surge",
        persona: "incident_commander",
        vehicleClearance: "ambulance_4x4",
        question: "Why does Sector #1 outrank others?",
        riverDischargeM3s: 172.78,
        cloudCoverPct: 96,
        blockedEdgeIds: ["e-adyar-kottur"],
        useLiveGemini: false,
      }),
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      verdictBadge: string;
      personaLabel: string;
      rationalePoints: string[];
    };
    expect(data.personaLabel).toContain("District Incident Commander");
    expect(data.rationalePoints.length).toBeGreaterThanOrEqual(2);
    expect(["GO", "CAUTION", "REROUTE"]).toContain(data.verdictBadge);
  });
});
