import { describe, expect, it } from "vitest";
import { analyzeEdgeFramePixels } from "../src/core/edgeVision.js";

describe("Edge UAV Pixel-Delta Keyframe & Water Segmentation", () => {
  it("detects water chromatic regions and avoids escalation when frames remain static", () => {
    const w = 64;
    const h = 64;
    const frameA = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < frameA.length; i += 4) {
      // Cool blue-teal water pixels
      frameA[i] = 28;
      frameA[i + 1] = 88;
      frameA[i + 2] = 152;
      frameA[i + 3] = 255;
    }

    const first = analyzeEdgeFramePixels(frameA, null, w, h);
    expect(first.shouldEscalateKeyframe).toBe(true);
    expect(first.waterCoveragePct).toBeGreaterThan(90);
    expect(first.dominantHotspotNorm).not.toBeNull();

    const staticNext = analyzeEdgeFramePixels(frameA, frameA, w, h);
    expect(staticNext.pixelDeltaPct).toBe(0);
    expect(staticNext.shouldEscalateKeyframe).toBe(false);
  });

  it("escalates keyframe and computes bounding box on sudden scene changes", () => {
    const w = 64;
    const h = 64;
    const prev = new Uint8ClampedArray(w * h * 4).fill(30);
    const curr = new Uint8ClampedArray(w * h * 4).fill(30);

    // Paint bright high-contrast anomaly quadrant
    for (let y = 16; y < 48; y += 1) {
      for (let x = 16; x < 48; x += 1) {
        const idx = (y * w + x) * 4;
        curr[idx] = 225;
        curr[idx + 1] = 65;
        curr[idx + 2] = 55;
        curr[idx + 3] = 255;
      }
    }

    const res = analyzeEdgeFramePixels(curr, prev, w, h);
    expect(res.shouldEscalateKeyframe).toBe(true);
    expect(res.pixelDeltaPct).toBeGreaterThan(15);
    expect(res.dominantHotspotNorm).not.toBeNull();
  });
});
