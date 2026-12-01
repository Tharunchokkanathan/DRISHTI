import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw, Satellite } from "lucide-react";
import {
  buildNavicGgaSentence,
  parseNavicNmea,
  type NavicTelemetrySummary,
} from "../../core/navic.js";
import type { GeorefAccuracyReport, UavTelemetry } from "../../core/types.js";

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

/** Interactive 3D pinhole photogrammetry calibration & <=10m GCP error inspector + NavIC decoder. */
export function GeorefLab({
  telemetry,
  accuracyReport,
  onUpdateTelemetry,
  onResetTelemetry,
  onSimulateDrift,
}: GeorefLabProps) {
  const autoSentence = buildNavicGgaSentence({
    lat: telemetry.gnss.lat,
    lon: telemetry.gnss.lon,
    altitudeM: telemetry.gnss.altitudeAGL_m,
    hdop: Number(((telemetry.gnss.horizontalAccuracyM ?? 1.6) / 1.45).toFixed(2)),
    timestampIso: telemetry.timestampIso,
  });

  const [manualOverride, setManualOverride] = useState<{
    sourceTimestamp: string;
    sentence: string;
    summary: NavicTelemetrySummary | null;
  } | null>(null);
  const [nmeaError, setNmeaError] = useState<string | null>(null);

  const isOverrideCurrent = manualOverride?.sourceTimestamp === telemetry.timestampIso;
  const nmeaInput = isOverrideCurrent ? manualOverride.sentence : autoSentence;
  let navicSummary: NavicTelemetrySummary | null = isOverrideCurrent
    ? manualOverride.summary
    : null;
  if (!isOverrideCurrent) {
    try {
      navicSummary = parseNavicNmea(autoSentence);
    } catch {
      navicSummary = null;
    }
  }

  async function handleDecodeNmea() {
    setNmeaError(null);
    try {
      const res = await fetch("/api/navic/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: nmeaInput }),
      });
      if (res.ok) {
        const decoded = (await res.json()) as NavicTelemetrySummary;
        setManualOverride({
          sourceTimestamp: telemetry.timestampIso,
          sentence: nmeaInput,
          summary: decoded,
        });
        onUpdateTelemetry({ horizontalAccuracyM: decoded.modeledUncertaintyM });
        return;
      }
      const errBody = (await res.json()) as { error?: string };
      setNmeaError(errBody.error || "Invalid NMEA sentence");
    } catch (networkErr) {
      try {
        const localDecoded = parseNavicNmea(nmeaInput);
        setManualOverride({
          sourceTimestamp: telemetry.timestampIso,
          sentence: nmeaInput,
          summary: localDecoded,
        });
        onUpdateTelemetry({ horizontalAccuracyM: localDecoded.modeledUncertaintyM });
      } catch (err) {
        setNmeaError(
          err instanceof Error
            ? err.message
            : networkErr instanceof Error
              ? networkErr.message
              : "Failed to parse NMEA sentence"
        );
      }
    }
  }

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

        <div className="navic-section">
          <div className="row-head status-banner">
            <h3 className="panel-title panel-title--inline">
              <Satellite size={16} aria-hidden="true" />
              ISRO NavIC (IRNSS) NMEA Telemetry Decoder
            </h3>
            <span className="status-pill status-pill--spectral">
              NavIC-modeled benchmark data
            </span>
          </div>

          <div className="navic-row">
            <label htmlFor="navic-nmea-input" className="sr-only">
              NavIC NMEA 0183 sentence
            </label>
            <input
              id="navic-nmea-input"
              type="text"
              className="input-field mono-telemetry navic-input"
              value={nmeaInput}
              onChange={(e) =>
                setManualOverride({
                  sourceTimestamp: telemetry.timestampIso,
                  sentence: e.target.value,
                  summary: navicSummary,
                })
              }
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleDecodeNmea()}
            >
              Decode &amp; Sync HDOP
            </button>
          </div>

          {nmeaError && (
            <p className="status-pill status-pill--critical status-banner" role="alert">
              {nmeaError}
            </p>
          )}

          {navicSummary && (
            <div className="telemetry-strip telemetry-strip--compact">
              <div className="telemetry-cell">
                <div className="telemetry-label">Constellation / Sentence</div>
                <div className="telemetry-value">
                  {navicSummary.constellation} ({navicSummary.sentenceType})
                </div>
              </div>
              <div className="telemetry-cell">
                <div className="telemetry-label">HDOP / Satellites</div>
                <div className="telemetry-value mono-telemetry">
                  {navicSummary.hdop} HDOP · {navicSummary.satellitesInView} SVs
                </div>
              </div>
              <div className="telemetry-cell">
                <div className="telemetry-label">Modeled Uncertainty Radius</div>
                <div className="telemetry-value mono-telemetry">
                  &plusmn;{navicSummary.modeledUncertaintyM} m
                </div>
              </div>
              <div className="telemetry-cell">
                <div className="telemetry-label">Checksum Verification</div>
                <div className="telemetry-value mono-telemetry">
                  {navicSummary.checksumValid ? "VALID NMEA-0183" : "UNVERIFIED"}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
