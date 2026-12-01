import { useEffect, useRef, useState } from "react";
import type { ScenarioPreset, UavTelemetry } from "../../core/types.js";

interface LiveFlightParams {
  activeScenario: ScenarioPreset;
  telemetry: UavTelemetry;
  onTickTelemetry: (nextTelemetry: UavTelemetry) => void;
}

/** Manages deterministic simulated UAV patrol motion & camera gimbal telemetry ticks. */
export function useLiveUavFlight({
  activeScenario,
  telemetry,
  onTickTelemetry,
}: LiveFlightParams) {
  const [liveFlight, setLiveFlight] = useState(false);
  const [flightStep, setFlightStep] = useState(0);

  const telemetryRef = useRef(telemetry);
  const callbackRef = useRef(onTickTelemetry);

  useEffect(() => {
    telemetryRef.current = telemetry;
    callbackRef.current = onTickTelemetry;
  }, [telemetry, onTickTelemetry]);

  useEffect(() => {
    if (!liveFlight) return;

    const timer = window.setInterval(() => {
      setFlightStep((prev) => {
        const nextStep = prev + 1;
        const base = activeScenario.telemetry;
        const cur = telemetryRef.current;
        const angle = nextStep * 0.25;
        const nextTelemetry: UavTelemetry = {
          ...cur,
          timestampIso: new Date().toISOString(),
          gnss: {
            ...cur.gnss,
            lat: Number((base.gnss.lat + Math.sin(angle) * 0.00045).toFixed(6)),
            lon: Number((base.gnss.lon + Math.cos(angle) * 0.00045).toFixed(6)),
          },
          orientation: {
            ...cur.orientation,
            yawDeg: Math.round((base.orientation.yawDeg + Math.sin(angle) * 8 + 360) % 360),
          },
        };
        callbackRef.current(nextTelemetry);
        return nextStep;
      });
    }, 1200);

    return () => window.clearInterval(timer);
  }, [liveFlight, activeScenario]);

  return {
    liveFlight,
    setLiveFlight,
    toggleLiveFlight: () => setLiveFlight((v) => !v),
    flightStep,
  };
}
