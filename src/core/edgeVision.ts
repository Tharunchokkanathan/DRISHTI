export interface EdgeFrameAnalysis {
  pixelDeltaPct: number;
  shouldEscalateKeyframe: boolean;
  waterCoveragePct: number;
  dominantHotspotNorm: [number, number, number, number] | null;
  sampledPixels: number;
}

/**
 * Computes pixel-level temporal frame-delta and aquatic/thermal anomaly regions on RGBA frame buffers.
 * Used for edge keyframe triage so only significant visual shifts trigger cloud Gemini escalation.
 */
export function analyzeEdgeFramePixels(
  currentRgba: Uint8ClampedArray,
  previousRgba: Uint8ClampedArray | null,
  width: number,
  height: number,
  deltaThresholdPct = 4.5
): EdgeFrameAnalysis {
  if (width <= 0 || height <= 0 || currentRgba.length < width * height * 4) {
    return {
      pixelDeltaPct: 0,
      shouldEscalateKeyframe: false,
      waterCoveragePct: 0,
      dominantHotspotNorm: null,
      sampledPixels: 0,
    };
  }

  const stride = Math.max(1, Math.floor(Math.min(width, height) / 32));
  let sampled = 0;
  let changed = 0;
  let waterOrAlertCount = 0;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hotspotCount = 0;

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const idx = (y * width + x) * 4;
      const r = currentRgba[idx];
      const g = currentRgba[idx + 1];
      const b = currentRgba[idx + 2];

      // Detect turbid floodwater / dark inundated pixels or bright rescue flare/roof contrast
      const isWaterTone = b > r + 12 && b >= g - 4 && b > 55;
      const isAlertContrast = r > 185 && g < 110 && b < 110;
      if (isWaterTone) {
        waterOrAlertCount += 1;
      }

      if (previousRgba && previousRgba.length === currentRgba.length) {
        const dr = Math.abs(r - previousRgba[idx]);
        const dg = Math.abs(g - previousRgba[idx + 1]);
        const db = Math.abs(b - previousRgba[idx + 2]);
        if ((dr + dg + db) / 3 > 22) {
          changed += 1;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
          hotspotCount += 1;
        }
      } else if (isAlertContrast || isWaterTone) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        hotspotCount += 1;
      }

      sampled += 1;
    }
  }

  const pixelDeltaPct =
    previousRgba && sampled > 0 ? Number(((changed / sampled) * 100).toFixed(1)) : 100;
  const waterCoveragePct =
    sampled > 0 ? Number(((waterOrAlertCount / sampled) * 100).toFixed(1)) : 0;

  const dominantHotspotNorm: [number, number, number, number] | null =
    hotspotCount >= 3 && maxX > minX && maxY > minY
      ? [
          Math.max(0, Math.round((minY / height) * 1000)),
          Math.max(0, Math.round((minX / width) * 1000)),
          Math.min(1000, Math.round(((maxY + stride) / height) * 1000)),
          Math.min(1000, Math.round(((maxX + stride) / width) * 1000)),
        ]
      : null;

  return {
    pixelDeltaPct,
    shouldEscalateKeyframe: !previousRgba || pixelDeltaPct >= deltaThresholdPct,
    waterCoveragePct,
    dominantHotspotNorm,
    sampledPixels: sampled,
  };
}
