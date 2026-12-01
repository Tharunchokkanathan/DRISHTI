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
