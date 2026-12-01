import { useState } from "react";
import { Satellite } from "lucide-react";
import {
  buildNavicGgaSentence,
  parseNavicNmea,
  type NavicTelemetrySummary,
} from "../../core/navic.js";
import type { UavTelemetry } from "../../core/types.js";

interface NavicDecoderCardProps {
  telemetry: UavTelemetry;
  onSyncAccuracyM: (modeledUncertaintyM: number) => void;
}

/** ISRO NavIC (IRNSS) NMEA 0183 checksum decoder and HDOP uncertainty synchronizer. */
export function NavicDecoderCard({
  telemetry,
  onSyncAccuracyM,
}: NavicDecoderCardProps) {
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
        onSyncAccuracyM(decoded.modeledUncertaintyM);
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
        onSyncAccuracyM(localDecoded.modeledUncertaintyM);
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
  );
}
