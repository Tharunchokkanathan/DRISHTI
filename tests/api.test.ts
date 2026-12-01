import { describe, expect, it } from "vitest";
import { createApiApp } from "../src/server/app.js";

const app = createApiApp();

describe("Hono API Security, Validation, and Multi-Agent Endpoints", () => {
  it("exposes health check without leaking secrets and enforces security headers", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");

    const data = (await res.json()) as { status: string; service: string };
    expect(data.status).toBe("ok");
    expect(data.service).toBe("drishti-eo");
  });

  it("rejects out-of-range telemetry coordinates with HTTP 400", async () => {
    const res = await app.request("/api/georef/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: "adyar-surge",
        telemetryOverride: {
          gnss: { lat: 999, lon: 80.2, altitudeAGL_m: 120 },
        },
      }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects malformed JSON and invalid scenario IDs safely", async () => {
    const badJson = await app.request("/api/mission/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    expect(badJson.status).toBe(400);

    const badScenario = await app.request("/api/mission/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenarioId: "../../etc/passwd" }),
    });
    expect(badScenario.status).toBe(400);
  });

  it("runs all 5 specialized agents and verifies <=10m georeferencing accuracy", async () => {
    const res = await app.request("/api/mission/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: "adyar-surge",
        useLiveGemini: false,
      }),
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      agentTrace: Array<{ agentId: string }>;
      accuracyReport: { passesTarget: boolean; meanPositionalErrorM: number };
      dispatchPlans: Array<{ priorityRank: number }>;
      detections: Array<{ groundCoord: { lat: number; lon: number } }>;
    };

    expect(data.agentTrace).toHaveLength(5);
    expect(data.agentTrace.map((a) => a.agentId)).toEqual([
      "perception",
      "georeferencing",
      "damage_analyst",
      "spatial_reasoner",
      "response_commander",
    ]);
    expect(data.accuracyReport.passesTarget).toBe(true);
    expect(data.accuracyReport.meanPositionalErrorM).toBeLessThanOrEqual(10);
    expect(data.dispatchPlans.length).toBeGreaterThan(0);
    expect(data.detections.length).toBeGreaterThan(0);
  });

  it("exports valid GeoJSON and CSV streams from detections", async () => {
    const analyze = await app.request("/api/mission/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenarioId: "ennore-surge", useLiveGemini: false }),
    });
    const mission = (await analyze.json()) as { detections: unknown[] };

    const geoRes = await app.request("/api/export/geojson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ detections: mission.detections }),
    });
    expect(geoRes.status).toBe(200);
    expect(geoRes.headers.get("Content-Type")).toContain("application/geo+json");

    const csvRes = await app.request("/api/export/csv", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ detections: mission.detections }),
    });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("Content-Type")).toContain("text/csv");
  });

  it("rejects oversized request payloads (HTTP 413) and unknown API routes (HTTP 404)", async () => {
    const hugeRes = await app.request("/api/mission/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(4 * 1024 * 1024),
      },
      body: JSON.stringify({ scenarioId: "adyar-surge" }),
    });
    expect(hugeRes.status).toBe(413);

    const missingRes = await app.request("/api/unknown-endpoint");
    expect(missingRes.status).toBe(404);
  });

  it("validates edge pipeline metrics and explainable dispatch citations across all scenarios", async () => {
    const scenariosRes = await app.request("/api/scenarios");
    expect(scenariosRes.status).toBe(200);
    const list = (await scenariosRes.json()) as {
      scenarios: Array<{ id: string; disasterType: string }>;
    };
    expect(list.scenarios).toHaveLength(4);
    expect(list.scenarios.some((s) => s.disasterType === "Earthquake")).toBe(true);

    const responses = await Promise.all(
      list.scenarios.map((sc) =>
        app.request("/api/mission/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scenarioId: sc.id, useLiveGemini: false }),
        })
      )
    );

    const bodies = await Promise.all(
      responses.map(async (res) => {
        expect(res.status).toBe(200);
        return (await res.json()) as {
          edgeMetrics: { bandwidthSavedPct: number; fps: number };
          resourcePool: { available: { rescueBoats: number }; remaining: { rescueBoats: number } };
          dispatchPlans: Array<{ rationale: string; evidenceIds: string[] }>;
        };
      })
    );

    for (const body of bodies) {
      expect(body.resourcePool.available.rescueBoats).toBeGreaterThan(0);
      expect(body.edgeMetrics.bandwidthSavedPct).toBeGreaterThan(50);
      expect(body.edgeMetrics.fps).toBeGreaterThan(15);
      expect(body.dispatchPlans[0].evidenceIds.length).toBeGreaterThan(0);
      expect(body.dispatchPlans[0].rationale.length).toBeGreaterThan(20);
    }
  });

  it("rejects spoofed image magic bytes and enforces hardened security headers", async () => {
    const spoofRes = await app.request("/api/mission/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: "adyar-surge",
        imageMimeType: "image/png",
        imageBase64: Buffer.from("<script>alert(1)</script>").toString("base64"),
      }),
    });
    expect(spoofRes.status).toBe(400);

    const health = await app.request("/api/health");
    expect(health.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(health.headers.get("Strict-Transport-Security")).toContain("max-age=");
  });
});
