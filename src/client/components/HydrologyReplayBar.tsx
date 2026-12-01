import {
  CHENNAI_2015_FLOOD_TIMELINE,
  type FloodTimelinePoint,
  type LiveEnvironmentSnapshot,
} from "../../core/chennaiFlood2015.js";

interface HydrologyReplayBarProps {
  envMode: "2015-replay" | "live-today";
  replayIndex: number;
  activeReplayPoint: FloodTimelinePoint;
  liveEnv: LiveEnvironmentSnapshot | null;
  onSwitchEnvMode: (mode: "2015-replay" | "live-today") => void;
  onReplayChange: (index: number) => void;
}

/** Interactive Nov-Dec 2015 verified GloFAS/ERA5 flood scrubber and live Open-Meteo toggle. */
export function HydrologyReplayBar({
  envMode,
  replayIndex,
  activeReplayPoint,
  liveEnv,
  onSwitchEnvMode,
  onReplayChange,
}: HydrologyReplayBarProps) {
  return (
    <section className="panel hydrology-panel" aria-labelledby="hydrology-bar-heading">
      <div className="panel-body panel-body--compact">
        <div className="row-head row-head--wrap">
          <div>
            <h2 id="hydrology-bar-heading" className="panel-heading-inline">
              {envMode === "2015-replay"
                ? `2015 Chennai Flood Replay · ${activeReplayPoint.date} (${activeReplayPoint.phaseLabel})`
                : `Live Chennai Open-Meteo Telemetry (${liveEnv?.source ?? "loading"})`}
            </h2>
            <p className="hydrology-subtitle">
              {envMode === "2015-replay"
                ? `${activeReplayPoint.historicalNote} ERA5 Rain: ${activeReplayPoint.era5RainMm}mm · Cloud Cover: ${activeReplayPoint.cloudCoverPct}%`
                : `Temp: ${liveEnv?.temperatureC ?? "--"}°C · Rain: ${liveEnv?.rainMm ?? 0}mm · Wind: ${liveEnv?.windSpeedKmh ?? "--"} km/h · Cloud: ${liveEnv?.cloudCoverPct ?? "--"}% · ${liveEnv?.recommendedSensor ?? "Optical EO"}`}
            </p>
          </div>
          <div className="header-controls">
            <button
              type="button"
              aria-pressed={envMode === "2015-replay"}
              className={`btn${envMode === "2015-replay" ? " btn-primary" : ""}`}
              onClick={() => onSwitchEnvMode("2015-replay")}
            >
              Dec 2015 Flood Data
            </button>
            <button
              type="button"
              aria-pressed={envMode === "live-today"}
              className={`btn${envMode === "live-today" ? " btn-primary" : ""}`}
              onClick={() => onSwitchEnvMode("live-today")}
            >
              Live Chennai API
            </button>
          </div>
        </div>

        {envMode === "2015-replay" && (
          <label className="slider-control slider-control--spaced" htmlFor="flood-replay-slider">
            <span>
              Replay Date (Real GloFAS / ERA5 Timeline):{" "}
              <strong className="mono-telemetry">
                {activeReplayPoint.date} · {activeReplayPoint.glofasDischargeM3s} m&sup3;/s
              </strong>
            </span>
            <input
              id="flood-replay-slider"
              type="range"
              min={0}
              max={CHENNAI_2015_FLOOD_TIMELINE.length - 1}
              value={replayIndex}
              aria-valuetext={`${activeReplayPoint.date}, ${activeReplayPoint.phaseLabel}, river discharge ${activeReplayPoint.glofasDischargeM3s} cubic meters per second`}
              onChange={(e) => onReplayChange(Number(e.target.value))}
            />
          </label>
        )}
      </div>
    </section>
  );
}
