import { Hono, type Context } from "hono";
import type { ZodType } from "zod";
import {
  CHENNAI_2015_FLOOD_TIMELINE,
  type LiveEnvironmentSnapshot,
} from "../core/chennaiFlood2015.js";
import { detectionsToCsv, detectionsToGeoJson } from "../core/exports.js";
import { evaluateGeorefAccuracy, georeferenceDetections } from "../core/georef.js";
import { mergeTelemetry } from "../core/missionBuilder.js";
import { parseNavicNmea } from "../core/navic.js";
import { getScenarioById, SCENARIO_PRESETS } from "../core/scenarios.js";
import { runAssistantCommander, runMissionAgents } from "./agents.js";
import {
  AnalyzeMissionSchema,
  AssistantAskSchema,
  ExportDetectionsSchema,
  GeorefEvaluateSchema,
  NavicParseSchema,
  validateUploadedImageMagicBytes,
} from "./validation.js";

const SECURITY_CSP =
  "default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

/** Shared JSON parser and Zod validator preventing route boilerplate duplication. */
async function parseJsonBody<T>(
  c: Context,
  schema: ZodType<T>,
  errorMessage = "Validation failed"
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return { ok: false, response: c.json({ error: "Invalid JSON payload" }, 400) };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: c.json({ error: errorMessage, details: parsed.error.flatten() }, 400),
    };
  }
  return { ok: true, data: parsed.data };
}

/** Create the Hono REST API server with hardened headers, validation, and rate guards. */
export function createApiApp(): Hono {
  const app = new Hono();
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();

  app.use("*", async (c, next) => {
    const contentLength = Number(c.req.header("content-length") || "0");
    if (contentLength > 3 * 1024 * 1024) {
      return c.json({ error: "Payload exceeds 3 MB security limit" }, 413);
    }

    if (c.req.path === "/api/mission/analyze" || c.req.path === "/api/assistant/ask") {
      const clientKey = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "local";
      const now = Date.now();
      const bucket = rateBuckets.get(clientKey);
      if (bucket && bucket.resetAt > now) {
        bucket.count += 1;
        if (bucket.count > 90) {
          return c.json({ error: "Rate limit exceeded. Retry shortly." }, 429);
        }
      } else {
        rateBuckets.set(clientKey, { count: 1, resetAt: now + 60_000 });
      }
    }

    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
    c.header("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    c.header("Content-Security-Policy", SECURITY_CSP);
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

  let envCache: { key: string; expiresAt: number; payload: LiveEnvironmentSnapshot } | null = null;

  app.get("/api/env/chennai", async (c) => {
    const latRaw = Number(c.req.query("lat") ?? "13.0124");
    const lonRaw = Number(c.req.query("lon") ?? "80.2412");
    const lat = Number.isFinite(latRaw) && Math.abs(latRaw) <= 90 ? Number(latRaw.toFixed(4)) : 13.0124;
    const lon = Number.isFinite(lonRaw) && Math.abs(lonRaw) <= 180 ? Number(lonRaw.toFixed(4)) : 80.2412;
    const cacheKey = `${lat},${lon}`;

    if (envCache && envCache.key === cacheKey && envCache.expiresAt > Date.now()) {
      return c.json({
        live: envCache.payload,
        historical2015: CHENNAI_2015_FLOOD_TIMELINE,
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    let live: LiveEnvironmentSnapshot = {
      source: "offline-fallback",
      fetchedAtIso: new Date().toISOString(),
      latitude: lat,
      longitude: lon,
      temperatureC: 29.5,
      rainMm: 0,
      windSpeedKmh: 18,
      cloudCoverPct: 30,
      riverDischargeM3s: 6.1,
      recommendedSensor: "Optical EO + UAV RGB",
    };

    try {
      const [wxRes, flRes] = await Promise.all([
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,rain,wind_speed_10m,cloud_cover&timezone=Asia/Kolkata`,
          { signal: controller.signal }
        ),
        fetch(
          `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&past_days=1&forecast_days=1`,
          { signal: controller.signal }
        ),
      ]);

      if (wxRes.ok && flRes.ok) {
        const wx = (await wxRes.json()) as {
          current?: {
            temperature_2m?: number;
            rain?: number;
            wind_speed_10m?: number;
            cloud_cover?: number;
          };
        };
        const fl = (await flRes.json()) as {
          daily?: { river_discharge?: number[] };
        };
        const cloud = Number(wx.current?.cloud_cover ?? 30);
        const discharge = Number(fl.daily?.river_discharge?.at(-1) ?? 6.1);
        live = {
          source: "open-meteo-live",
          fetchedAtIso: new Date().toISOString(),
          latitude: lat,
          longitude: lon,
          temperatureC: Number(wx.current?.temperature_2m ?? 29.5),
          rainMm: Number(wx.current?.rain ?? 0),
          windSpeedKmh: Number(wx.current?.wind_speed_10m ?? 18),
          cloudCoverPct: cloud,
          riverDischargeM3s: Number(discharge.toFixed(2)),
          recommendedSensor:
            cloud >= 55
              ? "SAR Radar (Clouds Occlude Optical)"
              : "Optical EO + UAV RGB",
        };
        envCache = {
          key: cacheKey,
          expiresAt: Date.now() + 5 * 60 * 1000,
          payload: live,
        };
      }
    } catch {
      // Offline/timeout fallback ensures uninterrupted emergency console resilience.
    } finally {
      clearTimeout(timer);
    }

    return c.json({ live, historical2015: CHENNAI_2015_FLOOD_TIMELINE });
  });

  app.post("/api/georef/evaluate", async (c) => {
    const parsed = await parseJsonBody(c, GeorefEvaluateSchema);
    if (!parsed.ok) return parsed.response;

    const scenario = getScenarioById(parsed.data.scenarioId);
    const telemetry = mergeTelemetry(scenario.telemetry, parsed.data.telemetryOverride);
    const detections = georeferenceDetections(scenario.detections, telemetry);
    const accuracyReport = evaluateGeorefAccuracy(scenario.groundControlPoints, telemetry, 10.0);

    return c.json({ telemetry, detections, accuracyReport });
  });

  app.post("/api/navic/parse", async (c) => {
    const parsed = await parseJsonBody(c, NavicParseSchema, "Invalid NMEA payload");
    if (!parsed.ok) return parsed.response;

    try {
      return c.json(parseNavicNmea(parsed.data.sentence));
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : "Failed to decode NMEA sentence" },
        400
      );
    }
  });

  app.post("/api/mission/analyze", async (c) => {
    const parsed = await parseJsonBody(c, AnalyzeMissionSchema);
    if (!parsed.ok) return parsed.response;

    if (parsed.data.imageBase64 && parsed.data.imageMimeType) {
      if (!validateUploadedImageMagicBytes(parsed.data.imageBase64, parsed.data.imageMimeType)) {
        return c.json({ error: "Uploaded image header does not match declared MIME type" }, 400);
      }
    }

    return c.json(await runMissionAgents(parsed.data));
  });

  app.post("/api/assistant/ask", async (c) => {
    const parsed = await parseJsonBody(c, AssistantAskSchema, "Invalid assistant query");
    if (!parsed.ok) return parsed.response;

    const scenario = getScenarioById(parsed.data.scenarioId);
    const telemetry = mergeTelemetry(scenario.telemetry, parsed.data.telemetryOverride);
    const recommendation = await runAssistantCommander({
      ...parsed.data,
      telemetry,
    });
    return c.json(recommendation);
  });

  app.post("/api/export/geojson", async (c) => {
    const parsed = await parseJsonBody(c, ExportDetectionsSchema, "Invalid detections payload");
    if (!parsed.ok) return parsed.response;

    const fc = detectionsToGeoJson(parsed.data.detections);
    return c.body(JSON.stringify(fc, null, 2), 200, {
      "Content-Type": "application/geo+json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="drishti-detections.geojson"',
    });
  });

  app.post("/api/export/csv", async (c) => {
    const parsed = await parseJsonBody(c, ExportDetectionsSchema, "Invalid detections payload");
    if (!parsed.ok) return parsed.response;

    const csv = detectionsToCsv(parsed.data.detections);
    return c.body(csv, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="drishti-detections.csv"',
    });
  });

  app.notFound((c) => c.json({ error: "Endpoint not found" }, 404));
  return app;
}
