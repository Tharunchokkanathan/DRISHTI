import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import type { GeorefAccuracyReport, UavTelemetry } from "../../core/types.js";
import { NavicDecoderCard } from "./NavicDecoderCard.js";

interface GeorefLabProps {
  telemetry: UavTelemetry;
  accuracyReport: GeorefAccuracyReport;
  onUpdateTelemetry: (patch: {
    altitudeAGL_m?: number;
    yawDeg?: number;
    pitchDeg?: number;
    rollDeg?: number;
    focalLengthMm?: number;
    horizontalAccuracyM?: number;
  }) => void;
  onResetTelemetry: () => void;
  onSimulateDrift: () => void;
}

/** Interactive 3D pinhole photogrammetry calibration & <=10m GCP error evaluator. */
export function GeorefLab({
  telemetry,
  accuracyReport,
  onUpdateTelemetry,
  onResetTelemetry,
  onSimulateDrift,
}: GeorefLabProps) {
  return (
    <section className="panel" aria-labelledby="georef-lab-heading">
      <div className="panel-header">
        <h2 id="georef-lab-heading" className="panel-title">
          3D Pinhole Georeferencing &amp; &le;10m Accuracy Evaluator
        </h2>
        <div className="header-controls">
          <button type="button" className="btn" onClick={onSimulateDrift}>
            Simulate IMU Drift
          </button>
          <button type="button" className="btn btn-primary" onClick={onResetTelemetry}>
            <RotateCcw size={15} aria-hidden="true" />
            Reset Calibrated
          </button>
        </div>
      </div>

      <div className="panel-body">
        <div className="telemetry-strip telemetry-strip--spaced">
          <div className="telemetry-cell">
            <div className="telemetry-label">Mean Positional Error (Target &le; 10m)</div>
            <div className="telemetry-value mono-telemetry">
              {accuracyReport.meanPositionalErrorM} m{" "}
              <span
                className={`status-pill pill-inline ${
                  accuracyReport.passesTarget
                    ? "status-pill--verified"
                    : "status-pill--critical"
                }`}
              >
                {accuracyReport.passesTarget ? (
                  <CheckCircle2 size={14} aria-hidden="true" />
                ) : (
                  <AlertTriangle size={14} aria-hidden="true" />
                )}
                {accuracyReport.passesTarget ? "PASS" : "EXCEEDS 10m"}
              </span>
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">RMSE / Max Error</div>
            <div className="telemetry-value mono-telemetry">
              {accuracyReport.rmseM} m / {accuracyReport.maxErrorM} m
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">95th Percentile Error (P95)</div>
            <div className="telemetry-value mono-telemetry">
              {accuracyReport.p95ErrorM} m
            </div>
          </div>
        </div>

        <div className="slider-grid slider-grid--spaced">
          <label className="slider-control" htmlFor="georef-alt-slider">
            <span>
              Altitude AGL:{" "}
              <strong className="mono-telemetry">{telemetry.gnss.altitudeAGL_m} m</strong>
            </span>
            <input
              id="georef-alt-slider"
              type="range"
              min={40}
              max={300}
              value={telemetry.gnss.altitudeAGL_m}
              aria-valuetext={`${telemetry.gnss.altitudeAGL_m} meters altitude above ground`}
              onChange={(e) =>
                onUpdateTelemetry({ altitudeAGL_m: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control" htmlFor="georef-pitch-slider">
            <span>
              Camera Pitch:{" "}
              <strong className="mono-telemetry">{telemetry.orientation.pitchDeg}&deg;</strong>
            </span>
            <input
              id="georef-pitch-slider"
              type="range"
              min={-90}
              max={-25}
              value={telemetry.orientation.pitchDeg}
              aria-valuetext={`${telemetry.orientation.pitchDeg} degrees pitch`}
              onChange={(e) =>
                onUpdateTelemetry({ pitchDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control" htmlFor="georef-yaw-slider">
            <span>
              UAV Yaw Heading:{" "}
              <strong className="mono-telemetry">{telemetry.orientation.yawDeg}&deg;</strong>
            </span>
            <input
              id="georef-yaw-slider"
              type="range"
              min={0}
              max={359}
              value={telemetry.orientation.yawDeg}
              aria-valuetext={`${telemetry.orientation.yawDeg} degrees yaw heading`}
              onChange={(e) =>
                onUpdateTelemetry({ yawDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control" htmlFor="georef-roll-slider">
            <span>
              Gimbal Roll:{" "}
              <strong className="mono-telemetry">{telemetry.orientation.rollDeg}&deg;</strong>
            </span>
            <input
              id="georef-roll-slider"
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={telemetry.orientation.rollDeg}
              aria-valuetext={`${telemetry.orientation.rollDeg} degrees roll`}
              onChange={(e) =>
                onUpdateTelemetry({ rollDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control" htmlFor="georef-focal-slider">
            <span>
              Focal Length:{" "}
              <strong className="mono-telemetry">{telemetry.intrinsics.focalLengthMm} mm</strong>
            </span>
            <input
              id="georef-focal-slider"
              type="range"
              min={14}
              max={50}
              value={telemetry.intrinsics.focalLengthMm}
              aria-valuetext={`${telemetry.intrinsics.focalLengthMm} millimeters focal length`}
              onChange={(e) =>
                onUpdateTelemetry({ focalLengthMm: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <caption className="sr-only">
              Ground Control Point positional error benchmark against 10-metre accuracy threshold
            </caption>
            <thead>
              <tr>
                <th scope="col">GCP Checkpoint</th>
                <th scope="col">GCP ID</th>
                <th scope="col">Estimated WGS84</th>
                <th scope="col">Ground-Truth WGS84</th>
                <th scope="col">Error (m)</th>
              </tr>
            </thead>
            <tbody>
              {accuracyReport.samples.map((s) => (
                <tr key={s.id}>
                  <td>{s.label}</td>
                  <td className="mono-telemetry">{s.id}</td>
                  <td className="mono-telemetry">
                    {s.estimated.lat.toFixed(6)}, {s.estimated.lon.toFixed(6)}
                  </td>
                  <td className="mono-telemetry">
                    {s.actual.lat.toFixed(6)}, {s.actual.lon.toFixed(6)}
                  </td>
                  <td className="mono-telemetry">
                    <span
                      className={`status-pill ${
                        s.errorM <= 10
                          ? "status-pill--verified"
                          : "status-pill--critical"
                      }`}
                    >
                      {s.errorM} m
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <NavicDecoderCard
          telemetry={telemetry}
          onSyncAccuracyM={(modeledUncertaintyM) =>
            onUpdateTelemetry({ horizontalAccuracyM: modeledUncertaintyM })
          }
        />
      </div>
    </section>
  );
}
