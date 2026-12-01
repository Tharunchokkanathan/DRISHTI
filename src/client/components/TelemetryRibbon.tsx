import type { RouteResult } from "../../core/types.js";

interface TelemetryRibbonProps {
  region: string;
  detectionCount: number;
  effectiveSarPct: number;
  envMode: "2015-replay" | "live-today";
  effectiveDischarge: number;
  topRoute?: RouteResult;
  navicAccuracyM?: number;
}

/** Real-time 6-cell telemetry ribbon summarizing sector metrics, discharge, and corridor ETA. */
export function TelemetryRibbon({
  region,
  detectionCount,
  effectiveSarPct,
  envMode,
  effectiveDischarge,
  topRoute,
  navicAccuracyM,
}: TelemetryRibbonProps) {
  return (
    <section className="telemetry-strip" aria-label="Mission telemetry summary">
      <div className="telemetry-cell">
        <div className="telemetry-label">Active Sector</div>
        <div className="telemetry-value">{region}</div>
      </div>
      <div className="telemetry-cell">
        <div className="telemetry-label">Georeferenced Targets</div>
        <div className="telemetry-value mono-telemetry">{detectionCount} objects</div>
      </div>
      <div className="telemetry-cell">
        <div className="telemetry-label">SAR Flood Inundation</div>
        <div className="telemetry-value mono-telemetry">{effectiveSarPct}%</div>
      </div>
      <div className="telemetry-cell">
        <div className="telemetry-label">
          {envMode === "2015-replay" ? "2015 GloFAS Discharge" : "Live River Discharge"}
        </div>
        <div className="telemetry-value mono-telemetry">{effectiveDischarge} m&sup3;/s</div>
      </div>
      <div className="telemetry-cell">
        <div className="telemetry-label">Top Priority Corridor</div>
        <div className="telemetry-value mono-telemetry">
          {topRoute?.reachable
            ? `${topRoute.distanceM} m · ${topRoute.estimatedEtaMin} min`
            : "Boat / Airlift Vector"}
        </div>
      </div>
      <div className="telemetry-cell">
        <div className="telemetry-label">NavIC Feed (Modeled)</div>
        <div className="telemetry-value mono-telemetry">
          $GIGGA · &plusmn;{navicAccuracyM ?? 1.6}m
        </div>
      </div>
    </section>
  );
}
