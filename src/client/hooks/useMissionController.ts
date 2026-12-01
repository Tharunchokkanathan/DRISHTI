import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  evaluateResponderDecision,
} from "../../core/contextAssistant.js";
import {
  CHENNAI_2015_FLOOD_TIMELINE,
  deriveBlockedEdgesFromDischarge,
  type FloodTimelinePoint,
  type LiveEnvironmentSnapshot,
} from "../../core/chennaiFlood2015.js";
import { projectGroundToPixel } from "../../core/georef.js";
import { buildLocalMissionState, mergeTelemetry } from "../../core/missionBuilder.js";
import { getScenarioById } from "../../core/scenarios.js";
import type {
  AssistantRecommendation,
  GeoreferencedDetection,
  MissionAnalysisResponse,
  ResponderPersona,
  ScenarioPreset,
  UavTelemetry,
  VehicleClearance,
} from "../../core/types.js";
import type { DockTab } from "../components/FloatingDock.js";

export interface TelemetryPatch {
  altitudeAGL_m?: number;
  yawDeg?: number;
  pitchDeg?: number;
  rollDeg?: number;
  focalLengthMm?: number;
  horizontalAccuracyM?: number;
}

export interface MissionControllerState {
  activeTab: DockTab;
  setActiveTab: (tab: DockTab) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  scenarioId: string;
  activeScenario: ScenarioPreset;
  telemetry: UavTelemetry;
  blockedEdgeIds: string[];
  mission: MissionAnalysisResponse;
  selectedDetectionId: string | null;
  setSelectedDetectionId: (id: string | null) => void;
  dropMode: boolean;
  setDropMode: (updater: (prev: boolean) => boolean) => void;
  liveFlight: boolean;
  toggleLiveFlight: () => void;
  flightStep: number;
  envMode: "2015-replay" | "live-today";
  replayIndex: number;
  activeReplayPoint: FloodTimelinePoint;
  liveEnv: LiveEnvironmentSnapshot | null;
  effectiveDischarge: number;
  effectiveCloudCover: number;
  effectiveSarPct: number;
  isAnalyzing: boolean;
  liveStatus: string;
  isUnknownRoute: boolean;
  persona: ResponderPersona;
  vehicleClearance: VehicleClearance;
  assistantQuestion: string;
  setAssistantQuestion: (q: string) => void;
  assistantReply: AssistantRecommendation;
  isAskingAssistant: boolean;
  handleSelectScenario: (nextId: string) => void;
  handleReplayChange: (nextIdx: number) => void;
  handleSwitchEnvMode: (nextMode: "2015-replay" | "live-today") => void;
  handleInjectSosAtCoord: (lat: number, lon: number) => void;
  handleToggleRoadBlocked: (edgeId: string) => void;
  handleTelemetryPatch: (patch: TelemetryPatch) => void;
  handleResetTelemetry: () => void;
  handleSimulateDrift: () => void;
  handleExport: (kind: "geojson" | "csv") => Promise<void>;
  handlePersonaChange: (nextPersona: ResponderPersona) => void;
  handleVehicleChange: (nextVehicle: VehicleClearance) => void;
  handleAskAssistant: (customQuestion?: string) => Promise<void>;
  runServerMissionAnalysis: (
    targetScenarioId: string,
    targetTelemetry: UavTelemetry,
    targetBlockedIds: string[],
    extraImage?: { base64: string; mime: "image/jpeg" | "image/png" | "image/webp" }
  ) => Promise<void>;
}

/** Central React hook orchestrating telemetry, 2015 hydrology replay, routing, and assistant context. */
export function useMissionController(): MissionControllerState {
  const [activeTab, setActiveTab] = useState<DockTab>("mission");
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [scenarioId, setScenarioId] = useState<string>("adyar-surge");
  const activeScenario = useMemo(() => getScenarioById(scenarioId), [scenarioId]);

  const [telemetry, setTelemetry] = useState<UavTelemetry>(() => activeScenario.telemetry);
  const [blockedEdgeIds, setBlockedEdgeIds] = useState<string[]>(() =>
    activeScenario.roadGraph.edges.filter((e) => e.initiallyBlocked).map((e) => e.id)
  );
  const [customSosDetections, setCustomSosDetections] = useState<GeoreferencedDetection[]>([]);
  const [mission, setMission] = useState<MissionAnalysisResponse>(() =>
    buildLocalMissionState(
      activeScenario.id,
      activeScenario.telemetry,
      activeScenario.roadGraph.edges.filter((e) => e.initiallyBlocked).map((e) => e.id)
    )
  );
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(
    () => activeScenario.detections[0]?.id ?? null
  );
  const [dropMode, setDropMode] = useState(false);
  const [liveFlight, setLiveFlight] = useState(false);
  const [flightStep, setFlightStep] = useState(0);
  const [envMode, setEnvMode] = useState<"2015-replay" | "live-today">("2015-replay");
  const [replayIndex, setReplayIndex] = useState<number>(3);
  const [liveEnv, setLiveEnv] = useState<LiveEnvironmentSnapshot | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>(
    "DRISHTI-EO ready. 5-agent disaster assessment loaded."
  );

  // Responder persona & tactical constraint context
  const [persona, setPersona] = useState<ResponderPersona>("ndrf_rescue");
  const [vehicleClearance, setVehicleClearance] = useState<VehicleClearance>("rescue_boat");
  const [assistantQuestion, setAssistantQuestion] = useState<string>(
    "Is our current corridor safe for this vehicle right now?"
  );
  const [assistantOverrideReply, setAssistantOverrideReply] =
    useState<AssistantRecommendation | null>(null);
  const [isAskingAssistant, setIsAskingAssistant] = useState(false);

  const telemetryRef = useRef(telemetry);
  telemetryRef.current = telemetry;

  const isUnknownRoute =
    typeof window !== "undefined" &&
    window.location.pathname !== "/" &&
    window.location.pathname !== "/index.html";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    const { lat, lon } = activeScenario.telemetry.gnss;
    fetch(`/api/env/chennai?lat=${lat}&lon=${lon}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { live?: LiveEnvironmentSnapshot } | null) => {
        if (active && data?.live) setLiveEnv(data.live);
      })
      .catch(() => {
        // Offline resilience keeps simulated replay active.
      });
    return () => {
      active = false;
    };
  }, [activeScenario]);

  const activeReplayPoint =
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

  const assistantReply = useMemo(() => {
    if (assistantOverrideReply) return assistantOverrideReply;
    return evaluateResponderDecision({
      scenarioId,
      persona,
      vehicleClearance,
      question: assistantQuestion,
      riverDischargeM3s: effectiveDischarge,
      cloudCoverPct: effectiveCloudCover,
      blockedEdgeIds,
      telemetry: mission.telemetry,
      detections: mission.detections,
      accuracyReport: mission.accuracyReport,
      dispatchPlans: mission.dispatchPlans,
    });
  }, [
    assistantOverrideReply,
    scenarioId,
    persona,
    vehicleClearance,
    assistantQuestion,
    effectiveDischarge,
    effectiveCloudCover,
    blockedEdgeIds,
    mission.telemetry,
    mission.detections,
    mission.accuracyReport,
    mission.dispatchPlans,
  ]);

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
        setTelemetry(nextTelemetry);
        setMission(
          buildLocalMissionState(
            scenarioId,
            nextTelemetry,
            blockedEdgeIds,
            customSosDetections,
            true
          )
        );
        return nextStep;
      });
    }, 1200);
    return () => window.clearInterval(timer);
  }, [liveFlight, activeScenario, scenarioId, blockedEdgeIds, customSosDetections]);

  const runServerMissionAnalysis = useCallback(
    async (
      targetScenarioId: string,
      targetTelemetry: UavTelemetry,
      targetBlockedIds: string[],
      extraImage?: { base64: string; mime: "image/jpeg" | "image/png" | "image/webp" }
    ) => {
      setIsAnalyzing(true);
      setAssistantOverrideReply(null);
      try {
        const res = await fetch("/api/mission/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenarioId: targetScenarioId,
            blockedEdgeIds: targetBlockedIds,
            telemetryOverride: {
              gnss: targetTelemetry.gnss,
              orientation: targetTelemetry.orientation,
              intrinsics: targetTelemetry.intrinsics,
            },
            imageBase64: extraImage?.base64,
            imageMimeType: extraImage?.mime,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as MissionAnalysisResponse;
          setMission(data);
          setSelectedDetectionId(data.detections[0]?.id ?? null);
          setLiveStatus(
            `Mission triage complete (${data.aiEngine}). Mean positional error ${data.accuracyReport.meanPositionalErrorM} metres.`
          );
          return;
        }
      } catch {
        // Fallback below preserves deterministic operations when offline.
      } finally {
        setIsAnalyzing(false);
      }

      const fallback = buildLocalMissionState(targetScenarioId, targetTelemetry, targetBlockedIds);
      setMission(fallback);
      setLiveStatus(
        `Local deterministic triage updated. Mean positional error ${fallback.accuracyReport.meanPositionalErrorM} metres.`
      );
    },
    []
  );

  function handleSelectScenario(nextId: string) {
    const nextScenario = getScenarioById(nextId);
    const nextBlocked = nextScenario.roadGraph.edges
      .filter((e) => e.initiallyBlocked)
      .map((e) => e.id);

    setLiveFlight(false);
    setDropMode(false);
    setCustomSosDetections([]);
    setAssistantOverrideReply(null);
    setScenarioId(nextId);
    setTelemetry(nextScenario.telemetry);
    setBlockedEdgeIds(nextBlocked);
    setSelectedDetectionId(nextScenario.detections[0]?.id ?? null);
    setMission(buildLocalMissionState(nextId, nextScenario.telemetry, nextBlocked, []));
    void runServerMissionAnalysis(nextId, nextScenario.telemetry, nextBlocked);
  }

  function handleReplayChange(nextIdx: number) {
    setReplayIndex(nextIdx);
    setAssistantOverrideReply(null);
    const point = CHENNAI_2015_FLOOD_TIMELINE[nextIdx] ?? CHENNAI_2015_FLOOD_TIMELINE[3];
    const autoBlocked = deriveBlockedEdgesFromDischarge(
      activeScenario.roadGraph.edges,
      point.glofasDischargeM3s
    );
    setBlockedEdgeIds(autoBlocked);
    setMission(
      buildLocalMissionState(scenarioId, telemetry, autoBlocked, customSosDetections, liveFlight)
    );
    setLiveStatus(
      `2015 Flood Replay (${point.date}): Discharge ${point.glofasDischargeM3s} m3/s, ${autoBlocked.length} road(s) submerged.`
    );
  }

  function handleSwitchEnvMode(nextMode: "2015-replay" | "live-today") {
    setEnvMode(nextMode);
    setAssistantOverrideReply(null);
    if (nextMode === "live-today") {
      const discharge = liveEnv?.riverDischargeM3s ?? 6.1;
      const autoBlocked = deriveBlockedEdgesFromDischarge(activeScenario.roadGraph.edges, discharge);
      setBlockedEdgeIds(autoBlocked);
      setMission(
        buildLocalMissionState(scenarioId, telemetry, autoBlocked, customSosDetections, liveFlight)
      );
      setLiveStatus(`Switched to Live Chennai Open-Meteo Telemetry (${discharge} m3/s discharge).`);
    } else {
      handleReplayChange(replayIndex);
    }
  }

  function handleInjectSosAtCoord(lat: number, lon: number) {
    const id = `sos-live-${customSosDetections.length + 1}`;
    const px = projectGroundToPixel({ lat, lon }, telemetry);
    const newDetection: GeoreferencedDetection = {
      id,
      objectClass: "person",
      label: `Live SOS Beacon #${customSosDetections.length + 1}`,
      confidence: 0.96,
      bboxNorm: [420, 420, 540, 540],
      severity: "catastrophic",
      source: "uav_rgb",
      notes: "Operator/citizen dynamic SOS pin injected live.",
      pixelCenter: { uPx: px.uPx, vPx: px.vPx },
      groundCoord: { lat, lon },
      slantRangeM: telemetry.gnss.altitudeAGL_m,
      groundFootprintM2: 14.5,
      positionalUncertaintyM: telemetry.gnss.horizontalAccuracyM ?? 1.6,
      timestampIso: new Date().toISOString(),
    };
    const nextSos = [...customSosDetections, newDetection];
    setCustomSosDetections(nextSos);
    setSelectedDetectionId(id);
    setDropMode(false);
    setAssistantOverrideReply(null);
    setMission(buildLocalMissionState(scenarioId, telemetry, blockedEdgeIds, nextSos));
    setLiveStatus(
      `Injected live SOS at ${lat.toFixed(5)}, ${lon.toFixed(5)}. Priority zones & rescue routes recomputed.`
    );
  }

  function handleToggleRoadBlocked(edgeId: string) {
    const nextBlocked = blockedEdgeIds.includes(edgeId)
      ? blockedEdgeIds.filter((id) => id !== edgeId)
      : [...blockedEdgeIds, edgeId];
    setBlockedEdgeIds(nextBlocked);
    setAssistantOverrideReply(null);
    setMission(buildLocalMissionState(scenarioId, telemetry, nextBlocked, customSosDetections));
    setLiveStatus(`Road corridor updated (${nextBlocked.length} blocked). Priority route recalculated.`);
  }

  function handleTelemetryPatch(patch: TelemetryPatch) {
    const nextTelemetry = mergeTelemetry(telemetry, {
      gnss: {
        altitudeAGL_m: patch.altitudeAGL_m ?? telemetry.gnss.altitudeAGL_m,
        horizontalAccuracyM: patch.horizontalAccuracyM ?? telemetry.gnss.horizontalAccuracyM,
      },
      orientation: {
        yawDeg: patch.yawDeg ?? telemetry.orientation.yawDeg,
        pitchDeg: patch.pitchDeg ?? telemetry.orientation.pitchDeg,
        rollDeg: patch.rollDeg ?? telemetry.orientation.rollDeg,
      },
      intrinsics: {
        focalLengthMm: patch.focalLengthMm ?? telemetry.intrinsics.focalLengthMm,
      },
    });
    setTelemetry(nextTelemetry);
    setAssistantOverrideReply(null);
    setMission(buildLocalMissionState(scenarioId, nextTelemetry, blockedEdgeIds, customSosDetections));
  }

  async function handleExport(kind: "geojson" | "csv") {
    const res = await fetch(`/api/export/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ detections: mission.detections }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = kind === "geojson" ? `drishti-${scenarioId}.geojson` : `drishti-${scenarioId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePersonaChange(nextPersona: ResponderPersona) {
    setPersona(nextPersona);
    setAssistantOverrideReply(null);
  }

  function handleVehicleChange(nextVehicle: VehicleClearance) {
    setVehicleClearance(nextVehicle);
    setAssistantOverrideReply(null);
  }

  async function handleAskAssistant(customQuestion?: string) {
    const questionText = (customQuestion ?? assistantQuestion).trim();
    if (!questionText) return;
    if (customQuestion) setAssistantQuestion(customQuestion);
    setIsAskingAssistant(true);
    try {
      const res = await fetch("/api/assistant/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId,
          persona,
          vehicleClearance,
          question: questionText,
          riverDischargeM3s: effectiveDischarge,
          cloudCoverPct: effectiveCloudCover,
          blockedEdgeIds,
          telemetryOverride: {
            gnss: telemetry.gnss,
            orientation: telemetry.orientation,
            intrinsics: telemetry.intrinsics,
          },
        }),
      });
      if (res.ok) {
        const reply = (await res.json()) as AssistantRecommendation;
        setAssistantOverrideReply(reply);
        setLiveStatus(`Assistant verdict (${reply.verdictBadge}): ${reply.headline}`);
      }
    } catch {
      // Derived memoized deterministic reply handles offline queries smoothly.
    } finally {
      setIsAskingAssistant(false);
    }
  }

  return {
    activeTab,
    setActiveTab,
    theme,
    toggleTheme: () => setTheme((t) => (t === "light" ? "dark" : "light")),
    scenarioId,
    activeScenario,
    telemetry,
    blockedEdgeIds,
    mission,
    selectedDetectionId,
    setSelectedDetectionId,
    dropMode,
    setDropMode,
    liveFlight,
    toggleLiveFlight: () => setLiveFlight((v) => !v),
    flightStep,
    envMode,
    replayIndex,
    activeReplayPoint,
    liveEnv,
    effectiveDischarge,
    effectiveCloudCover,
    effectiveSarPct,
    isAnalyzing,
    liveStatus,
    isUnknownRoute,
    persona,
    vehicleClearance,
    assistantQuestion,
    setAssistantQuestion,
    assistantReply,
    isAskingAssistant,
    handleSelectScenario,
    handleReplayChange,
    handleSwitchEnvMode,
    handleInjectSosAtCoord,
    handleToggleRoadBlocked,
    handleTelemetryPatch,
    handleResetTelemetry: () => {
      setLiveFlight(false);
      handleTelemetryPatch({
        altitudeAGL_m: activeScenario.telemetry.gnss.altitudeAGL_m,
        yawDeg: activeScenario.telemetry.orientation.yawDeg,
        pitchDeg: activeScenario.telemetry.orientation.pitchDeg,
        rollDeg: activeScenario.telemetry.orientation.rollDeg,
        focalLengthMm: activeScenario.telemetry.intrinsics.focalLengthMm,
        horizontalAccuracyM: activeScenario.telemetry.gnss.horizontalAccuracyM,
      });
    },
    handleSimulateDrift: () => {
      setLiveFlight(false);
      handleTelemetryPatch({
        yawDeg: (telemetry.orientation.yawDeg + 22) % 360,
        pitchDeg: -34,
        rollDeg: 11,
      });
    },
    handleExport,
    handlePersonaChange,
    handleVehicleChange,
    handleAskAssistant,
    runServerMissionAnalysis,
  };
}
