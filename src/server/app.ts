import { Hono } from "hono";
import { detectionsToCsv, detectionsToGeoJson } from "../core/exports.js";
import { evaluateGeorefAccuracy, georeferenceDetections } from "../core/georef.js";
import { parseNavicNmea } from "../core/navic.js";
import { getScenarioById, SCENARIO_PRESETS } from "../core/scenarios.js";
import { runMissionAgents } from "./agents.js";
import {
  AnalyzeMissionSchema,
  ExportDetectionsSchema,
  GeorefEvaluateSchema,
  NavicParseSchema,
} from "./validation.js";

export function createApiApp(): Hono {
  const app = new Hono();

  // Security headers and payload size guard across all routes
  app.use("*", async (c, next) => {
    const contentLength = Number(c.req.header("content-length") || "0");
    if (contentLength > 3 * 1024 * 1024) {
      return c.json({ error: "Payload exceeds 3 MB security limit" }, 413);
    }
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
    c.header(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );
  });

  app.get("/api/health", (c) => {
    const key = process.env.GEMINI_API_KEY?.trim();
    return c.json({
      status: "ok",
      service: "drishti-eo",
      geminiConfigured: Boolean(key && key !== "your_gemini_api_key_here"),
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/scenarios", (c) => {
    return c.json({
      scenarios: SCENARIO_PRESETS.map((s) => ({
        id: s.id,
        name: s.name,
        region: s.region,
        disasterType: s.disasterType,
        summary: s.summary,
        populationExposed: s.populationExposed,
        sarInundationPct: s.sarInundationPct,
        hyperspectralAlert: s.hyperspectralAlert,
        telemetry: s.telemetry,
        roadGraph: s.roadGraph,
        facilities: s.facilities,
        groundControlPoints: s.groundControlPoints,
      })),
    });
  });

  app.post("/api/georef/evaluate", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload" }, 400);
    }

    const parsed = GeorefEvaluateSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        400
      );
    }

    const scenario = getScenarioById(parsed.data.scenarioId);
    const ov = parsed.data.telemetryOverride;
    const telemetry = ov
      ? {
          ...scenario.telemetry,
          gnss: { ...scenario.telemetry.gnss, ...ov.gnss },
          orientation: { ...scenario.telemetry.orientation, ...ov.orientation },
          intrinsics: { ...scenario.telemetry.intrinsics, ...ov.intrinsics },
        }
      : scenario.telemetry;

    const detections = georeferenceDetections(scenario.detections, telemetry);
    const accuracyReport = evaluateGeorefAccuracy(
      scenario.groundControlPoints,
      telemetry,
      10.0
    );

    return c.json({ telemetry, detections, accuracyReport });
  });

  app.post("/api/navic/parse", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload" }, 400);
    }

    const parsed = NavicParseSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "Invalid NMEA payload", details: parsed.error.flatten() },
        400
      );
    }

    try {
      const summary = parseNavicNmea(parsed.data.sentence);
      return c.json(summary);
    } catch (err) {
      return c.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Failed to decode NMEA sentence",
        },
        400
      );
    }
  });

  app.post("/api/mission/analyze", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload" }, 400);
    }

    const parsed = AnalyzeMissionSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        400
      );
    }

    const result = await runMissionAgents(parsed.data);
    return c.json(result);
  });

  app.post("/api/export/geojson", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload" }, 400);
    }

    const parsed = ExportDetectionsSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid detections payload" }, 400);
    }

    const fc = detectionsToGeoJson(parsed.data.detections);
    c.header("Content-Type", "application/geo+json; charset=utf-8");
    c.header(
      "Content-Disposition",
      'attachment; filename="drishti-detections.geojson"'
    );
    return c.body(JSON.stringify(fc, null, 2));
  });

  app.post("/api/export/csv", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload" }, 400);
    }

    const parsed = ExportDetectionsSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid detections payload" }, 400);
    }

    const csv = detectionsToCsv(parsed.data.detections);
    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header(
      "Content-Disposition",
      'attachment; filename="drishti-detections.csv"'
    );
    return c.body(csv);
  });

  app.all("/api/*", (c) => c.json({ error: "API route not found" }, 404));

  return app;
}
