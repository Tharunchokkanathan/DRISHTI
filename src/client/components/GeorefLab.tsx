import { useEffect, useState } from "react";
import { RotateCcw, AlertTriangle, CheckCircle2, Satellite } from "lucide-react";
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

export function GeorefLab({
  telemetry,
  accuracyReport,
  onUpdateTelemetry,
  onResetTelemetry,
  onSimulateDrift,
}: GeorefLabProps) {
  const [nmeaInput, setNmeaInput] = useState<string>(() =>
    buildNavicGgaSentence({
      lat: telemetry.gnss.lat,
      lon: telemetry.gnss.lon,
      altitudeM: telemetry.gnss.altitudeAGL_m,
      hdop: Number(((telemetry.gnss.horizontalAccuracyM ?? 1.6) / 1.45).toFixed(2)),
      timestampIso: telemetry.timestampIso,
    })
  );
  const [navicSummary, setNavicSummary] = useState<NavicTelemetrySummary | null>(() => {
    try {
      return parseNavicNmea(
        buildNavicGgaSentence({
          lat: telemetry.gnss.lat,
          lon: telemetry.gnss.lon,
          altitudeM: telemetry.gnss.altitudeAGL_m,
        })
      );
    } catch {
      return null;
    }
  });
  const [nmeaError, setNmeaError] = useState<string | null>(null);

  useEffect(() => {
    const freshSentence = buildNavicGgaSentence({
      lat: telemetry.gnss.lat,
      lon: telemetry.gnss.lon,
      altitudeM: telemetry.gnss.altitudeAGL_m,
      hdop: Number(((telemetry.gnss.horizontalAccuracyM ?? 1.6) / 1.45).toFixed(2)),
      timestampIso: telemetry.timestampIso,
    });
    setNmeaInput(freshSentence);
    try {
      setNavicSummary(parseNavicNmea(freshSentence));
      setNmeaError(null);
    } catch {
      // ignore
    }
  }, [telemetry.gnss.lat, telemetry.gnss.lon, telemetry.gnss.altitudeAGL_m, telemetry.gnss.horizontalAccuracyM, telemetry.timestampIso]);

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
        setNavicSummary(decoded);
        onUpdateTelemetry({ horizontalAccuracyM: decoded.modeledUncertaintyM });
        return;
      }
      const errBody = (await res.json()) as { error?: string };
      setNmeaError(errBody.error || "Invalid NMEA sentence");
    } catch {
      try {
        const localDecoded = parseNavicNmea(nmeaInput);
        setNavicSummary(localDecoded);
        onUpdateTelemetry({ horizontalAccuracyM: localDecoded.modeledUncertaintyM });
      } catch (err) {
        setNmeaError(
          err instanceof Error ? err.message : "Failed to parse NMEA sentence"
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
        <div className="telemetry-strip" style={{ marginBottom: 16 }}>
          <div className="telemetry-cell">
            <div className="telemetry-label">Mean Positional Error (Target &le; 10m)</div>
            <div className="telemetry-value mono-telemetry">
              {accuracyReport.meanPositionalErrorM} m{" "}
              <span
                className={`status-pill ${
                  accuracyReport.passesTarget
                    ? "status-pill--verified"
                    : "status-pill--critical"
                }`}
                style={{ marginLeft: 8 }}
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

        <div className="slider-grid" style={{ marginBottom: 20 }}>
          <label className="slider-control">
            <span>
              Altitude AGL:{" "}
              <strong className="mono-telemetry">{telemetry.gnss.altitudeAGL_m} m</strong>
            </span>
            <input
              type="range"
              min={40}
              max={300}
              value={telemetry.gnss.altitudeAGL_m}
              onChange={(e) =>
                onUpdateTelemetry({ altitudeAGL_m: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control">
            <span>
              Camera Pitch:{" "}
              <strong className="mono-telemetry">{telemetry.orientation.pitchDeg}&deg;</strong>
            </span>
            <input
              type="range"
              min={-90}
              max={-25}
              value={telemetry.orientation.pitchDeg}
              onChange={(e) =>
                onUpdateTelemetry({ pitchDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control">
            <span>
              UAV Yaw Heading:{" "}
              <strong className="mono-telemetry">{telemetry.orientation.yawDeg}&deg;</strong>
            </span>
            <input
              type="range"
              min={0}
              max={359}
              value={telemetry.orientation.yawDeg}
              onChange={(e) =>
                onUpdateTelemetry({ yawDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control">
            <span>
              Gimbal Roll:{" "}
              <strong className="mono-telemetry">{telemetry.orientation.rollDeg}&deg;</strong>
            </span>
            <input
              type="range"
              min={-15}
              max={15}
              step={0.5}
              value={telemetry.orientation.rollDeg}
              onChange={(e) =>
                onUpdateTelemetry({ rollDeg: Number(e.target.value) })
              }
            />
          </label>

          <label className="slider-control">
            <span>
              Focal Length:{" "}
              <strong className="mono-telemetry">{telemetry.intrinsics.focalLengthMm} mm</strong>
            </span>
            <input
              type="range"
              min={14}
              max={50}
              value={telemetry.intrinsics.focalLengthMm}
              onChange={(e) =>
                onUpdateTelemetry({ focalLengthMm: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>GCP Checkpoint</th>
                <th>Pixel (u, v)</th>
                <th>Estimated WGS84</th>
                <th>Ground-Truth WGS84</th>
                <th>Error (m)</th>
              </tr>
            </thead>
            <tbody>
              {accuracyReport.samples.map((s) => (
                <tr key={s.id}>
                  <td>{s.label}</td>
                  <td className="mono-telemetry">
                    {s.id}
                  </td>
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

        <div
          style={{
            marginTop: 22,
            paddingTop: 18,
            borderTop: "1px solid var(--rule-hairline)",
          }}
        >
          <div className="row-head" style={{ marginBottom: 10 }}>
            <h3 className="panel-title" style={{ margin: 0 }}>
              <Satellite size={16} aria-hidden="true" />
              ISRO NavIC (IRNSS) NMEA Telemetry Decoder
            </h3>
            <span className="status-pill status-pill--spectral">
              NavIC-modeled benchmark data
            </span>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            <label htmlFor="navic-nmea-input" className="sr-only">
              NavIC NMEA 0183 sentence
            </label>
            <input
              id="navic-nmea-input"
              type="text"
              className="input-field mono-telemetry"
              style={{ flex: "1 1 320px" }}
              value={nmeaInput}
              onChange={(e) => setNmeaInput(e.target.value)}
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
            <p className="status-pill status-pill--critical" style={{ marginBottom: 10 }}>
              {nmeaError}
            </p>
          )}

          {navicSummary && (
            <div className="telemetry-strip" style={{ marginBottom: 0 }}>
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
