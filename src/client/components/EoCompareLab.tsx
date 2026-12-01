import { useEffect, useRef, useState } from "react";
import type { GeoreferencedDetection, ScenarioPreset } from "../../core/types.js";

type CompareMode = "before-after" | "sar-radar" | "hyperspectral";

interface EoCompareLabProps {
  scenario: ScenarioPreset;
  detections: GeoreferencedDetection[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string) => void;
}

export function EoCompareLab({
  scenario,
  detections,
  selectedDetectionId,
  onSelectDetection,
}: EoCompareLabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [splitPct, setSplitPct] = useState(52);
  const [layerMode, setLayerMode] = useState<CompareMode>("sar-radar");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const splitX = Math.round((splitPct / 100) * w);

    ctx.clearRect(0, 0, w, h);

    // Left Side: Pre-Disaster Reference Optical EO
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();

    ctx.fillStyle = "#223029";
    ctx.fillRect(0, 0, w, h);

    // Urban blocks + road grid + dry river corridor
    ctx.fillStyle = "#2E4037";
    for (let gx = 40; gx < w; gx += 120) {
      for (let gy = 40; gy < h; gy += 95) {
        ctx.fillRect(gx, gy, 88, 62);
      }
    }
    ctx.fillStyle = "#1D4D6B";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.bezierCurveTo(w * 0.35, h * 0.48, w * 0.65, h * 0.64, w, h * 0.52);
    ctx.lineTo(w, h * 0.64);
    ctx.bezierCurveTo(w * 0.65, h * 0.74, w * 0.35, h * 0.58, 0, h * 0.66);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w * 0.45, 0);
    ctx.lineTo(w * 0.52, h);
    ctx.stroke();
    ctx.restore();

    // Right Side: Post-Disaster Optical / SAR / Hyperspectral Fusion
    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, w - splitX, h);
    ctx.clip();

    if (layerMode === "sar-radar") {
      ctx.fillStyle = "#141A21";
      ctx.fillRect(0, 0, w, h);
      // SAR radar speckle texture & dark specular floodwater
      for (let i = 0; i < 600; i += 1) {
        const sx = (i * 97) % w;
        const sy = (i * 53) % h;
        ctx.fillStyle = i % 2 === 0 ? "rgba(226,232,240,0.08)" : "rgba(15,23,42,0.2)";
        ctx.fillRect(sx, sy, 3, 2);
      }
      ctx.fillStyle = "rgba(13, 115, 102, 0.42)";
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.58, w * 0.36, h * 0.25, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (layerMode === "hyperspectral") {
      ctx.fillStyle = "#171C28";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(55, 48, 163, 0.48)";
      ctx.beginPath();
      ctx.ellipse(w * 0.46, h * 0.54, w * 0.31, h * 0.22, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(180, 83, 9, 0.38)";
      ctx.beginPath();
      ctx.ellipse(w * 0.58, h * 0.45, w * 0.18, h * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#2E2922";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(180, 83, 9, 0.36)";
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.58, w * 0.38, h * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Detection bounding boxes overlaid across scene
    for (const det of detections) {
      const [ymin, xmin, ymax, xmax] = det.bboxNorm;
      const x = (xmin / 1000) * w;
      const y = (ymin / 1000) * h;
      const bw = ((xmax - xmin) / 1000) * w;
      const bh = ((ymax - ymin) / 1000) * h;
      const isSelected = det.id === selectedDetectionId;

      ctx.strokeStyle =
        det.severity === "catastrophic"
          ? "#EF4444"
          : det.severity === "major"
            ? "#F59E0B"
            : "#10B981";
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.strokeRect(x, y, bw, bh);

      ctx.fillStyle = "rgba(11, 18, 22, 0.85)";
      const tag = `${det.objectClass.toUpperCase()} · ${det.groundCoord.lat.toFixed(4)}, ${det.groundCoord.lon.toFixed(4)}`;
      ctx.font = "600 11px IBM Plex Mono, monospace";
      const tw = ctx.measureText(tag).width + 10;
      ctx.fillRect(x, Math.max(0, y - 20), tw, 18);
      ctx.fillStyle = "#EDF2F7";
      ctx.fillText(tag, x + 5, Math.max(13, y - 7));
    }

    // Split divider line
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, h);
    ctx.stroke();
  }, [scenario, detections, splitPct, layerMode, selectedDetectionId]);

  return (
    <section className="panel" aria-labelledby="eo-compare-heading">
      <div className="panel-header">
        <h2 id="eo-compare-heading" className="panel-title">
          Multi-Temporal &amp; ISRO EO/SAR Fusion Inspector
        </h2>
        <div className="header-controls">
          <button
            type="button"
            aria-pressed={layerMode === "sar-radar"}
            className={`btn${layerMode === "sar-radar" ? " btn-primary" : ""}`}
            onClick={() => setLayerMode("sar-radar")}
          >
            SAR Flood Mask
          </button>
          <button
            type="button"
            aria-pressed={layerMode === "hyperspectral"}
            className={`btn${layerMode === "hyperspectral" ? " btn-primary" : ""}`}
            onClick={() => setLayerMode("hyperspectral")}
          >
            Hyperspectral
          </button>
          <button
            type="button"
            aria-pressed={layerMode === "before-after"}
            className={`btn${layerMode === "before-after" ? " btn-primary" : ""}`}
            onClick={() => setLayerMode("before-after")}
          >
            Optical Delta
          </button>
        </div>
      </div>

      <div className="panel-body">
        <div className="telemetry-strip" style={{ marginBottom: 14 }}>
          <div className="telemetry-cell">
            <div className="telemetry-label">SAR Cloud-Penetrating Inundation</div>
            <div className="telemetry-value mono-telemetry">
              {scenario.sarInundationPct}% area flooded
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">Hyperspectral Band Signature</div>
            <div className="telemetry-value">{scenario.hyperspectralAlert}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">Estimated Exposed Population</div>
            <div className="telemetry-value mono-telemetry">
              {scenario.populationExposed.toLocaleString()} residents
            </div>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={860}
          height={390}
          role="img"
          className="canvas-stage"
          aria-label="Split screen pre-disaster optical versus post-disaster SAR and hyperspectral satellite view"
        />

        <div className="slider-control--spaced">
          <label className="slider-control" htmlFor="eo-swipe-slider">
            <span>
              Temporal Swipe Divider:{" "}
              <strong className="mono-telemetry">{splitPct}%</strong> (Left: Pre-Disaster
              Optical · Right: {layerMode.toUpperCase()})
            </span>
            <input
              id="eo-swipe-slider"
              type="range"
              min={5}
              max={95}
              value={splitPct}
              aria-valuetext={`${splitPct} percent pre-disaster optical split`}
              onChange={(e) => setSplitPct(Number(e.target.value))}
            />
          </label>
        </div>

        <div className="road-toggle-list">
          {detections.map((det) => (
            <button
              key={det.id}
              type="button"
              aria-pressed={det.id === selectedDetectionId}
              className={`road-chip${det.id === selectedDetectionId ? " road-chip--blocked" : ""}`}
              onClick={() => onSelectDetection(det.id)}
            >
              <span>{det.label}</span>
              <span className="mono-telemetry">({det.source})</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
