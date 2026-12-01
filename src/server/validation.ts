import { z } from "zod";

export const TelemetryOverrideSchema = z
  .object({
    gnss: z
      .object({
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
        altitudeAGL_m: z.number().min(5).max(5000),
        horizontalAccuracyM: z.number().min(0.1).max(50).optional(),
      })
      .partial()
      .optional(),
    orientation: z
      .object({
        yawDeg: z.number().min(0).max(360),
        pitchDeg: z.number().min(-90).max(-5),
        rollDeg: z.number().min(-45).max(45),
      })
      .partial()
      .optional(),
    intrinsics: z
      .object({
        focalLengthMm: z.number().min(4).max(400),
        sensorWidthMm: z.number().min(2).max(100),
        sensorHeightMm: z.number().min(2).max(100),
        imageWidthPx: z.number().int().min(160).max(12000),
        imageHeightPx: z.number().int().min(120).max(12000),
        radialDistortionK1: z.number().min(-0.5).max(0.5).optional(),
      })
      .partial()
      .optional(),
  })
  .strict();

export const RawDetectionInputSchema = z.object({
  id: z.string().min(1).max(64),
  objectClass: z.enum([
    "person",
    "vehicle",
    "building",
    "road_segment",
    "flood_zone",
    "bridge",
  ]),
  label: z.string().min(1).max(140),
  confidence: z.number().min(0).max(1),
  bboxNorm: z.tuple([
    z.number().min(0).max(1000),
    z.number().min(0).max(1000),
    z.number().min(0).max(1000),
    z.number().min(0).max(1000),
  ]),
  severity: z.enum(["catastrophic", "major", "minor", "intact"]),
  source: z.enum(["uav_rgb", "optical_eo", "sar_radar", "hyperspectral"]),
  notes: z.string().max(400).optional(),
});

export const AnalyzeMissionSchema = z.object({
  scenarioId: z
    .string()
    .regex(/^[a-z0-9-]+$/i, "Invalid scenario identifier")
    .default("adyar-surge"),
  blockedEdgeIds: z.array(z.string().max(80)).max(50).optional(),
  telemetryOverride: TelemetryOverrideSchema.optional(),
  customDetections: z.array(RawDetectionInputSchema).max(60).optional(),
  imageBase64: z.string().max(2_500_000, "Uploaded image exceeds 2.5MB encoded limit").optional(),
  imageMimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
  edgeMetrics: z
    .object({
      fps: z.number().min(1).max(240),
      latencyMsPerFrame: z.number().min(0.5).max(2000),
      framesAnalyzed: z.number().int().min(1).max(100000),
      keyframesEscalated: z.number().int().min(0).max(10000),
    })
    .optional(),
  useLiveGemini: z.boolean().optional(),
});

export const GeorefEvaluateSchema = z.object({
  scenarioId: z.string().regex(/^[a-z0-9-]+$/i).default("adyar-surge"),
  telemetryOverride: TelemetryOverrideSchema.optional(),
});

export const NavicParseSchema = z.object({
  sentence: z
    .string()
    .trim()
    .min(10, "NMEA sentence is too short")
    .max(256, "NMEA sentence exceeds 256 characters")
    .regex(/^\$[A-Z]{5},/, "Expected valid NMEA sentence starting with $TALKER"),
});

export const ExportDetectionsSchema = z.object({
  detections: z
    .array(
      RawDetectionInputSchema.extend({
        pixelCenter: z.object({ uPx: z.number(), vPx: z.number() }),
        groundCoord: z.object({ lat: z.number(), lon: z.number() }),
        slantRangeM: z.number(),
        groundFootprintM2: z.number(),
        positionalUncertaintyM: z.number(),
        timestampIso: z.string(),
      })
    )
    .max(500),
});

export const AssistantAskSchema = z.object({
  scenarioId: z.string().regex(/^[a-z0-9-]+$/i).default("adyar-surge"),
  persona: z
    .enum(["ndrf_rescue", "ambulance_medical", "gis_analyst", "incident_commander"])
    .default("ndrf_rescue"),
  vehicleClearance: z
    .enum(["rescue_boat", "ambulance_4x4", "heavy_truck_10t"])
    .default("rescue_boat"),
  question: z.string().trim().min(2).max(400),
  riverDischargeM3s: z.number().min(0).max(5000).default(172.78),
  cloudCoverPct: z.number().min(0).max(100).default(96),
  blockedEdgeIds: z.array(z.string().max(80)).max(50).default([]),
  telemetryOverride: TelemetryOverrideSchema.optional(),
  useLiveGemini: z.boolean().optional(),
});

/** Verify uploaded base64 payload matches the declared raster image magic bytes. */
export function validateUploadedImageMagicBytes(
  base64: string,
  mimeType: "image/jpeg" | "image/png" | "image/webp"
): boolean {
  try {
    const clean = base64.includes(",") ? base64.split(",").pop() || "" : base64;
    const head = Buffer.from(clean.slice(0, 24), "base64");
    if (head.length < 4) return false;
    if (mimeType === "image/png") {
      return head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
    }
    if (mimeType === "image/jpeg") {
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    }
    if (mimeType === "image/webp") {
      return head.subarray(0, 4).toString("ascii") === "RIFF";
    }
    return false;
  } catch {
    return false;
  }
}
