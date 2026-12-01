import { useEffect, useState } from "react";
import {
  CHENNAI_2015_FLOOD_TIMELINE,
  type FloodTimelinePoint,
  type LiveEnvironmentSnapshot,
} from "../../core/chennaiFlood2015.js";
import type { ScenarioPreset } from "../../core/types.js";

/** Manages Nov-Dec 2015 verified GloFAS/ERA5 flood scrubber and live Open-Meteo polling. */
export function useHydrologyReplay(activeScenario: ScenarioPreset) {
  const [envMode, setEnvMode] = useState<"2015-replay" | "live-today">("2015-replay");
  const [replayIndex, setReplayIndex] = useState<number>(3);
  const [liveEnv, setLiveEnv] = useState<LiveEnvironmentSnapshot | null>(null);
  const [envNotice, setEnvNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const { lat, lon } = activeScenario.telemetry.gnss;
    fetch(`/api/env/chennai?lat=${lat}&lon=${lon}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: { live?: LiveEnvironmentSnapshot } | null) => {
        if (active && data?.live) {
          setLiveEnv(data.live);
          setEnvNotice(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setEnvNotice(
            err instanceof Error
              ? `Open-Meteo poll unavailable (${err.message}); verified 2015 archive active`
              : "Open-Meteo offline; verified 2015 archive active"
          );
        }
      });

    return () => {
      active = false;
    };
  }, [activeScenario]);

  const activeReplayPoint: FloodTimelinePoint =
    CHENNAI_2015_FLOOD_TIMELINE[replayIndex] ?? CHENNAI_2015_FLOOD_TIMELINE[3];

  const effectiveDischarge =
    envMode === "2015-replay"
      ? activeReplayPoint.glofasDischargeM3s
      : (liveEnv?.riverDischargeM3s ?? 6.1);

  const effectiveCloudCover =
    envMode === "2015-replay"
      ? activeReplayPoint.cloudCoverPct
      : (liveEnv?.cloudCoverPct ?? 30);

  const effectiveSarPct =
    envMode === "2015-replay"
      ? activeReplayPoint.sarInundationPct
      : Number(Math.min(45, Math.max(4, effectiveDischarge * 0.45)).toFixed(1));

  return {
    envMode,
    setEnvMode,
    replayIndex,
    setReplayIndex,
    activeReplayPoint,
    liveEnv,
    envNotice,
    effectiveDischarge,
    effectiveCloudCover,
    effectiveSarPct,
  };
}
