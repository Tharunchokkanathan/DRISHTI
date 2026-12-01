import type {
  GeoPoint,
  GeorefAccuracyReport,
  GeoreferencedDetection,
  GroundControlPoint,
  NormalizedBBox,
  PointErrorSample,
  RawDetection,
  UavTelemetry,
} from "./types.js";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_RADIUS_M = 6371000;
const WGS84_A = 6378137.0;
const WGS84_E2 = 0.0066943799901413165;

export interface GroundProjectionResult {
  coord: GeoPoint;
  eastOffsetM: number;
  northOffsetM: number;
  slantRangeM: number;
  gsdMetersPerPx: number;
  positionalUncertaintyM: number;
}

/**
 * Computes great-circle distance in metres between two WGS84 points using Haversine.
 */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLon = (b.lon - a.lon) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Converts local East/North metric offsets relative to a WGS84 origin into lat/lon.
 */
export function enuOffsetToGeo(
  origin: GeoPoint,
  eastM: number,
  northM: number
): GeoPoint {
  const latRad = origin.lat * DEG_TO_RAD;
  const sinLat = Math.sin(latRad);
  const denom = 1 - WGS84_E2 * sinLat * sinLat;
  const meridionalRadius = (WGS84_A * (1 - WGS84_E2)) / Math.pow(denom, 1.5);
  const primeVerticalRadius = WGS84_A / Math.sqrt(denom);

  const dLat = (northM / meridionalRadius) * RAD_TO_DEG;
  const dLon =
    (eastM / (primeVerticalRadius * Math.max(0.1, Math.cos(latRad)))) *
    RAD_TO_DEG;

  return {
    lat: Number((origin.lat + dLat).toFixed(7)),
    lon: Number((origin.lon + dLon).toFixed(7)),
  };
}

/**
 * Converts a target WGS84 point into local East/North metric offsets from origin.
 */
export function geoToEnuOffset(
  origin: GeoPoint,
  target: GeoPoint
): { eastM: number; northM: number } {
  const latRad = origin.lat * DEG_TO_RAD;
  const sinLat = Math.sin(latRad);
  const denom = 1 - WGS84_E2 * sinLat * sinLat;
  const meridionalRadius = (WGS84_A * (1 - WGS84_E2)) / Math.pow(denom, 1.5);
  const primeVerticalRadius = WGS84_A / Math.sqrt(denom);

  const dLatRad = (target.lat - origin.lat) * DEG_TO_RAD;
  const dLonRad = (target.lon - origin.lon) * DEG_TO_RAD;

  return {
    eastM: dLonRad * primeVerticalRadius * Math.cos(latRad),
    northM: dLatRad * meridionalRadius,
  };
}

function rotateCameraRayToWorldEnu(
  xNorm: number,
  yNorm: number,
  orientation: UavTelemetry["orientation"]
): { east: number; north: number; up: number } {
  const roll = orientation.rollDeg * DEG_TO_RAD;
  const pitch = orientation.pitchDeg * DEG_TO_RAD;
  const yaw = orientation.yawDeg * DEG_TO_RAD;

  // Base optical frame before gimbal rotation: +X=Right(East), +Y=Forward(North), +Z=Up
  const cx = xNorm;
  const cy = 1.0;
  const cz = -yNorm;

  // 1. Roll around optical forward axis (+Y)
  const rx = cx * Math.cos(roll) + cz * Math.sin(roll);
  const ry = cy;
  const rz = -cx * Math.sin(roll) + cz * Math.cos(roll);

  // 2. Pitch around lateral axis (+X); -90 deg pitches forward vector straight down (-Z)
  const px = rx;
  const py = ry * Math.cos(pitch) - rz * Math.sin(pitch);
  const pz = ry * Math.sin(pitch) + rz * Math.cos(pitch);

  // 3. Yaw clockwise from true North around Up (+Z)
  const east = px * Math.cos(yaw) + py * Math.sin(yaw);
  const north = -px * Math.sin(yaw) + py * Math.cos(yaw);
  const up = pz;

  const norm = Math.hypot(east, north, up) || 1;
  return { east: east / norm, north: north / norm, up: up / norm };
}

/**
 * Projects a single image pixel (uPx, vPx) to a real-world WGS84 coordinate
 * using UAV GNSS, 3D gimbal orientation, and pinhole camera intrinsics.
 */
export function projectPixelToGround(
  uPx: number,
  vPx: number,
  telemetry: UavTelemetry
): GroundProjectionResult {
  const { intrinsics, orientation, gnss } = telemetry;
  const fxPx =
    (intrinsics.focalLengthMm / intrinsics.sensorWidthMm) *
    intrinsics.imageWidthPx;
  const fyPx =
    (intrinsics.focalLengthMm / intrinsics.sensorHeightMm) *
    intrinsics.imageHeightPx;

  const cx = intrinsics.imageWidthPx / 2;
  const cy = intrinsics.imageHeightPx / 2;

  let xNorm = (uPx - cx) / fxPx;
  let yNorm = (vPx - cy) / fyPx;

  if (intrinsics.radialDistortionK1 && intrinsics.radialDistortionK1 !== 0) {
    const r2 = xNorm * xNorm + yNorm * yNorm;
    const factor = 1 + intrinsics.radialDistortionK1 * r2;
    if (factor > 0.25) {
      xNorm /= factor;
      yNorm /= factor;
    }
  }

  const ray = rotateCameraRayToWorldEnu(xNorm, yNorm, orientation);

  // Prevent division by zero or upward-sky rays by clamping shallow grazing rays
  const effectiveUp = Math.min(-0.08, ray.up);
  const scaleT = gnss.altitudeAGL_m / -effectiveUp;

  const eastOffsetM = ray.east * scaleT;
  const northOffsetM = ray.north * scaleT;
  const slantRangeM = Math.hypot(eastOffsetM, northOffsetM, gnss.altitudeAGL_m);

  const gsdMetersPerPx =
    slantRangeM / Math.max(1, (fxPx + fyPx) / 2);

  // Propagate horizontal GNSS sigma (~1.8 m) + 0.6 deg IMU angular uncertainty
  const gnssSigmaM = gnss.horizontalAccuracyM ?? 1.8;
  const imuAngularSigmaRad = 0.6 * DEG_TO_RAD;
  const angularErrM = slantRangeM * imuAngularSigmaRad;
  const positionalUncertaintyM = Math.hypot(gnssSigmaM, angularErrM);

  const coord = enuOffsetToGeo(
    { lat: gnss.lat, lon: gnss.lon },
    eastOffsetM,
    northOffsetM
  );

  return {
    coord,
    eastOffsetM: Number(eastOffsetM.toFixed(2)),
    northOffsetM: Number(northOffsetM.toFixed(2)),
    slantRangeM: Number(slantRangeM.toFixed(2)),
    gsdMetersPerPx: Number(gsdMetersPerPx.toFixed(4)),
    positionalUncertaintyM: Number(positionalUncertaintyM.toFixed(2)),
  };
}

/**
 * Projects a ground WGS84 coordinate back into pixel coordinates (uPx, vPx)
 * for inverse verification and calibration diagnostics.
 */
export function projectGroundToPixel(
  target: GeoPoint,
  telemetry: UavTelemetry
): { uPx: number; vPx: number } {
  const { intrinsics, orientation, gnss } = telemetry;
  const { eastM, northM } = geoToEnuOffset(
    { lat: gnss.lat, lon: gnss.lon },
    target
  );
  const upM = -gnss.altitudeAGL_m;

  const yaw = orientation.yawDeg * DEG_TO_RAD;
  const pitch = orientation.pitchDeg * DEG_TO_RAD;
  const roll = orientation.rollDeg * DEG_TO_RAD;

  // Inverse yaw
  const py = eastM * Math.sin(yaw) + northM * Math.cos(yaw);
  const px = eastM * Math.cos(yaw) - northM * Math.sin(yaw);
  const pz = upM;

  // Inverse pitch
  const rx = px;
  const ry = py * Math.cos(-pitch) - pz * Math.sin(-pitch);
  const rz = py * Math.sin(-pitch) + pz * Math.cos(-pitch);

  // Inverse roll
  const cx = rx * Math.cos(-roll) + rz * Math.sin(-roll);
  const cy = Math.max(0.01, ry);
  const cz = -rx * Math.sin(-roll) + rz * Math.cos(-roll);

  const fxPx =
    (intrinsics.focalLengthMm / intrinsics.sensorWidthMm) *
    intrinsics.imageWidthPx;
  const fyPx =
    (intrinsics.focalLengthMm / intrinsics.sensorHeightMm) *
    intrinsics.imageHeightPx;

  const xNorm = cx / cy;
  const yNorm = -cz / cy;

  return {
    uPx: Number((intrinsics.imageWidthPx / 2 + xNorm * fxPx).toFixed(2)),
    vPx: Number((intrinsics.imageHeightPx / 2 + yNorm * fyPx).toFixed(2)),
  };
}

/**
 * Converts a normalized detection bbox [ymin, xmin, ymax, xmax] (0..1000)
 * into a fully georeferenced record with ground footprint and uncertainty.
 */
export function georeferenceDetection(
  detection: RawDetection,
  telemetry: UavTelemetry
): GeoreferencedDetection {
  const [ymin, xmin, ymax, xmax] = detection.bboxNorm;
  const { imageWidthPx, imageHeightPx } = telemetry.intrinsics;

  const uPx = ((xmin + xmax) / 2000) * imageWidthPx;
  const vPx = ((ymin + ymax) / 2000) * imageHeightPx;

  const centerProj = projectPixelToGround(uPx, vPx, telemetry);

  const topLeftProj = projectPixelToGround(
    (xmin / 1000) * imageWidthPx,
    (ymin / 1000) * imageHeightPx,
    telemetry
  );
  const bottomRightProj = projectPixelToGround(
    (xmax / 1000) * imageWidthPx,
    (ymax / 1000) * imageHeightPx,
    telemetry
  );

  const widthM = Math.max(
    1,
    Math.abs(bottomRightProj.eastOffsetM - topLeftProj.eastOffsetM)
  );
  const heightM = Math.max(
    1,
    Math.abs(bottomRightProj.northOffsetM - topLeftProj.northOffsetM)
  );

  return {
    ...detection,
    pixelCenter: {
      uPx: Number(uPx.toFixed(1)),
      vPx: Number(vPx.toFixed(1)),
    },
    groundCoord: centerProj.coord,
    slantRangeM: centerProj.slantRangeM,
    groundFootprintM2: Number((widthM * heightM).toFixed(1)),
    positionalUncertaintyM: centerProj.positionalUncertaintyM,
    timestampIso: telemetry.timestampIso,
  };
}

/**
 * Georeferences a full batch of raw detections.
 */
export function georeferenceDetections(
  detections: RawDetection[],
  telemetry: UavTelemetry
): GeoreferencedDetection[] {
  return detections.map((det) => georeferenceDetection(det, telemetry));
}

/**
 * Evaluates georeferencing accuracy against known Ground Control Points (GCPs)
 * and tests whether Mean Positional Error meets the <= 10.0m deliverable target.
 */
export function evaluateGeorefAccuracy(
  gcps: GroundControlPoint[],
  telemetry: UavTelemetry,
  targetThresholdM = 10.0
): GeorefAccuracyReport {
  if (gcps.length === 0) {
    return {
      targetThresholdM,
      sampleCount: 0,
      meanPositionalErrorM: 0,
      rmseM: 0,
      maxErrorM: 0,
      p95ErrorM: 0,
      passesTarget: false,
      samples: [],
    };
  }

  const samples: PointErrorSample[] = gcps.map((gcp) => {
    const projected = projectPixelToGround(gcp.uPx, gcp.vPx, telemetry);
    const errorM = Number(
      haversineMeters(projected.coord, gcp.trueCoord).toFixed(2)
    );
    return {
      id: gcp.id,
      label: gcp.label,
      estimated: projected.coord,
      actual: gcp.trueCoord,
      errorM,
    };
  });

  const errors = samples.map((s) => s.errorM).sort((a, b) => a - b);
  const sum = errors.reduce((acc, v) => acc + v, 0);
  const sqSum = errors.reduce((acc, v) => acc + v * v, 0);
  const meanPositionalErrorM = Number((sum / errors.length).toFixed(2));
  const rmseM = Number(Math.sqrt(sqSum / errors.length).toFixed(2));
  const maxErrorM = errors[errors.length - 1];
  const p95Idx = Math.min(
    errors.length - 1,
    Math.floor(0.95 * (errors.length - 1))
  );
  const p95ErrorM = errors[p95Idx];

  return {
    targetThresholdM,
    sampleCount: samples.length,
    meanPositionalErrorM,
    rmseM,
    maxErrorM,
    p95ErrorM,
    passesTarget: meanPositionalErrorM <= targetThresholdM,
    samples,
  };
}

export function bboxCenterNormalized(bbox: NormalizedBBox): {
  xNorm: number;
  yNorm: number;
} {
  const [ymin, xmin, ymax, xmax] = bbox;
  return {
    xNorm: (xmin + xmax) / 2000,
    yNorm: (ymin + ymax) / 2000,
  };
}
