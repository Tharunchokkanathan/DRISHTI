import { useCallback, useEffect, useMemo, useState } from "react";
import {
  evaluateResponderDecision,
} from "../../core/contextAssistant.js";
import {
  CHENNAI_2015_FLOOD_TIMELINE,
  deriveBlockedEdgesFromDischarge,
} from "../../core/chennaiFlood2015.js";
import { projectGroundToPixel } from "../../core/georef.js";
import { buildLocalMissionState, mergeTelemetry } from "../../core/missionBuilder.js";
import { getScenarioById } from "../../core/scenarios.js";
import type {
  AssistantRecommendation,
  GeoreferencedDetection,
  MissionAnalysisResponse,
  ResponderPersona,
  UavTelemetry,
  VehicleClearance,
} from "../../core/types.js";
import type { DockTab } from "../components/FloatingDock.js";
import { useHydrologyReplay } from "./useHydrologyReplay.js";
import { useLiveUavFlight } from "./useLiveUavFlight.js";

export interface TelemetryPatch {
  altitudeAGL_m?: number;
  yawDeg?: number;
  pitchDeg?: number;
  rollDeg?: number;
  focalLengthMm?: number;
  horizontalAccuracyM?: number;
}

/** Central React hook composing flight simulation, hydrology replay, spatial routing, and responder assistant state. */
export function useMissionController() {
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
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>(
    "DRISHTI-EO ready. 5-agent disaster assessment loaded."
  );

  const [persona, setPersona] = useState<ResponderPersona>("ndrf_rescue");
  const [vehicleClearance, setVehicleClearance] = useState<VehicleClearance>("rescue_boat");
  const [assistantQuestion, setAssistantQuestion] = useState<string>(
    "Is our current corridor safe for this vehicle right now?"
  );
  const [assistantOverrideReply, setAssistantOverrideReply] =
    useState<AssistantRecommendation | null>(null);
  const [isAskingAssistant, setIsAskingAssistant] = useState(false);

  const hydrology = useHydrologyReplay(activeScenario);
  const flight = useLiveUavFlight({
    activeScenario,
    telemetry,
    onTickTelemetry: (nextTelemetry) => {
      setTelemetry(nextTelemetry);
      setMission(
        buildLocalMissionState(scenarioId, nextTelemetry, blockedEdgeIds, customSosDetections, true)
      );
    },
  });

  const isUnknownRoute =
    typeof window !== "undefined" &&
    window.location.pathname !== "/" &&
    window.location.pathname !== "/index.html";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const assistantReply = useMemo(() => {
    if (assistantOverrideReply) return assistantOverrideReply;
    return evaluateResponderDecision({
      scenarioId,
      persona,
      vehicleClearance,
      question: assistantQuestion,
      riverDischargeM3s: hydrology.effectiveDischarge,
      cloudCoverPct: hydrology.effectiveCloudCover,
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
    hydrology.effectiveDischarge,
    hydrology.effectiveCloudCover,
    blockedEdgeIds,
    mission.telemetry,
    mission.detections,
    mission.accuracyReport,
    mission.dispatchPlans,
  ]);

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
      } catch (err) {
        setLiveStatus(
          err instanceof Error
            ? `Server unavailable (${err.message}); deterministic local triage computed.`
            : "Local deterministic triage computed."
        );
      } finally {
        setIsAnalyzing(false);
      }

      const fallback = buildLocalMissionState(targetScenarioId, targetTelemetry, targetBlockedIds);
      setMission(fallback);
    },
    []
  );

  function handleSelectScenario(nextId: string) {
    const nextScenario = getScenarioById(nextId);
    const nextBlocked = nextScenario.roadGraph.edges
      .filter((e) => e.initiallyBlocked)
      .map((e) => e.id);

    flight.setLiveFlight(false);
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
    hydrology.setReplayIndex(nextIdx);
    setAssistantOverrideReply(null);
    const point = CHENNAI_2015_FLOOD_TIMELINE[nextIdx] ?? CHENNAI_2015_FLOOD_TIMELINE[3];
    const autoBlocked = deriveBlockedEdgesFromDischarge(
      activeScenario.roadGraph.edges,
      point.glofasDischargeM3s
    );
    setBlockedEdgeIds(autoBlocked);
    setMission(
      buildLocalMissionState(scenarioId, telemetry, autoBlocked, customSosDetections, flight.liveFlight)
    );
    setLiveStatus(
      `2015 Flood Replay (${point.date}): Discharge ${point.glofasDischargeM3s} m3/s, ${autoBlocked.length} road(s) submerged.`
    );
  }

  function handleSwitchEnvMode(nextMode: "2015-replay" | "live-today") {
    hydrology.setEnvMode(nextMode);
    setAssistantOverrideReply(null);
    if (nextMode === "live-today") {
      const discharge = hydrology.liveEnv?.riverDischargeM3s ?? 6.1;
      const autoBlocked = deriveBlockedEdgesFromDischarge(activeScenario.roadGraph.edges, discharge);
      setBlockedEdgeIds(autoBlocked);
      setMission(
        buildLocalMissionState(scenarioId, telemetry, autoBlocked, customSosDetections, flight.liveFlight)
      );
      setLiveStatus(`Switched to Live Chennai Open-Meteo Telemetry (${discharge} m3/s discharge).`);
    } else {
      handleReplayChange(hydrology.replayIndex);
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
          riverDischargeM3s: hydrology.effectiveDischarge,
          cloudCoverPct: hydrology.effectiveCloudCover,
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
    } catch (err) {
      setLiveStatus(
        err instanceof Error
          ? `Assistant local rule engine active (${err.message})`
          : "Assistant local rule engine active."
      );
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
    liveFlight: flight.liveFlight,
    toggleLiveFlight: flight.toggleLiveFlight,
    flightStep: flight.flightStep,
    envMode: hydrology.envMode,
    replayIndex: hydrology.replayIndex,
    activeReplayPoint: hydrology.activeReplayPoint,
    liveEnv: hydrology.liveEnv,
    effectiveDischarge: hydrology.effectiveDischarge,
    effectiveCloudCover: hydrology.effectiveCloudCover,
    effectiveSarPct: hydrology.effectiveSarPct,
    isAnalyzing,
    liveStatus: hydrology.envNotice ? `${liveStatus} (${hydrology.envNotice})` : liveStatus,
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
      flight.setLiveFlight(false);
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
      flight.setLiveFlight(false);
      handleTelemetryPatch({
        yawDeg: (telemetry.orientation.yawDeg + 22) % 360,
        pitchDeg: -34,
        rollDeg: 11,
      });
    },
    handleExport,
    handlePersonaChange: (next: ResponderPersona) => {
      setPersona(next);
      setAssistantOverrideReply(null);
    },
    handleVehicleChange: (next: VehicleClearance) => {
      setVehicleClearance(next);
      setAssistantOverrideReply(null);
    },
    handleAskAssistant,
    runServerMissionAnalysis,
  };
}
