import type { GeoreferencedDetection } from "./types.js";

export interface GeoJsonFeatureCollection {
  type: "FeatureCollection";
  metadata: {
    generatedAt: string;
    totalDetections: number;
    crs: string;
  };
  features: Array<{
    type: "Feature";
    id: string;
    geometry: {
      type: "Point";
      coordinates: [number, number];
    };
    properties: {
      objectClass: string;
      label: string;
      confidence: number;
      severity: string;
      source: string;
      bboxNorm: [number, number, number, number];
      pixelCenter: { uPx: number; vPx: number };
      slantRangeM: number;
      groundFootprintM2: number;
      positionalUncertaintyM: number;
      timestampIso: string;
      notes?: string;
    };
  }>;
}

/**
 * Sanitizes CSV cell values against spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function sanitizeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Converts georeferenced detection records into a valid RFC-7946 GeoJSON FeatureCollection.
 */
export function detectionsToGeoJson(
  detections: GeoreferencedDetection[],
  generatedAt = new Date().toISOString()
): GeoJsonFeatureCollection {
  return {
    type: "FeatureCollection",
    metadata: {
      generatedAt,
      totalDetections: detections.length,
      crs: "EPSG:4326 (WGS84)",
    },
    features: detections.map((det) => ({
      type: "Feature",
      id: det.id,
      geometry: {
        type: "Point",
        coordinates: [det.groundCoord.lon, det.groundCoord.lat],
      },
      properties: {
        objectClass: det.objectClass,
        label: det.label,
        confidence: det.confidence,
        severity: det.severity,
        source: det.source,
        bboxNorm: det.bboxNorm,
        pixelCenter: det.pixelCenter,
        slantRangeM: det.slantRangeM,
        groundFootprintM2: det.groundFootprintM2,
        positionalUncertaintyM: det.positionalUncertaintyM,
        timestampIso: det.timestampIso,
        notes: det.notes,
      },
    })),
  };
}

/**
 * Converts georeferenced detections into an injection-safe CSV table.
 */
export function detectionsToCsv(detections: GeoreferencedDetection[]): string {
  const headers = [
    "id",
    "object_class",
    "label",
    "confidence",
    "severity",
    "source",
    "lat",
    "lon",
    "bbox_ymin",
    "bbox_xmin",
    "bbox_ymax",
    "bbox_xmax",
    "pixel_u",
    "pixel_v",
    "slant_range_m",
    "footprint_m2",
    "uncertainty_m",
    "timestamp_iso",
  ];

  const rows = detections.map((det) => [
    sanitizeCsvCell(det.id),
    sanitizeCsvCell(det.objectClass),
    sanitizeCsvCell(det.label),
    sanitizeCsvCell(det.confidence),
    sanitizeCsvCell(det.severity),
    sanitizeCsvCell(det.source),
    sanitizeCsvCell(det.groundCoord.lat),
    sanitizeCsvCell(det.groundCoord.lon),
    sanitizeCsvCell(det.bboxNorm[0]),
    sanitizeCsvCell(det.bboxNorm[1]),
    sanitizeCsvCell(det.bboxNorm[2]),
    sanitizeCsvCell(det.bboxNorm[3]),
    sanitizeCsvCell(det.pixelCenter.uPx),
    sanitizeCsvCell(det.pixelCenter.vPx),
    sanitizeCsvCell(det.slantRangeM),
    sanitizeCsvCell(det.groundFootprintM2),
    sanitizeCsvCell(det.positionalUncertaintyM),
    sanitizeCsvCell(det.timestampIso),
  ]);

  return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
}
