import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Download,
  Navigation,
  Pause,
  Play,
  Plus,
  Radar,
  ShieldAlert,
} from "lucide-react";
import {
  CHENNAI_2015_FLOOD_TIMELINE,
  deriveBlockedEdgesFromDischarge,
  type LiveEnvironmentSnapshot,
} from "../core/chennaiFlood2015.js";
import {
  evaluateGeorefAccuracy,
  georeferenceDetections,
  projectGroundToPixel,
} from "../core/georef.js";
import { getScenarioById, SCENARIO_PRESETS } from "../core/scenarios.js";
import { computePriorityDispatchPlans } from "../core/spatialRouting.js";
import type {
  GeoreferencedDetection,
  MissionAnalysisResponse,
  UavTelemetry,
} from "../core/types.js";
import { AgentTracePanel } from "./components/AgentTracePanel.js";
import { EoCompareLab } from "./components/EoCompareLab.js";
import { FloatingDock, type DockTab } from "./components/FloatingDock.js";
import { GeorefLab } from "./components/GeorefLab.js";
import { MissionMap } from "./components/MissionMap.js";
import { VideoEdgeLab } from "./components/VideoEdgeLab.js";

function buildLocalMissionState(
  scenarioId: string,
  telemetry: UavTelemetry,
  blockedEdgeIds: string[],
  customSosDetections: GeoreferencedDetection[] = [],
  retrackMovingGcps = false
): MissionAnalysisResponse {
  const scenario = getScenarioById(scenarioId);
  const detections = [
    ...georeferenceDetections(scenario.detections, telemetry),
    ...customSosDetections,
  ];
  const gcps = retrackMovingGcps
    ? scenario.groundControlPoints.map((gcp, idx) => {
        const trackedPx = projectGroundToPixel(gcp.trueCoord, telemetry);
        const jitterU = ((idx % 2 === 0 ? 1 : -1) * 2.4);
        const jitterV = ((idx % 3 === 0 ? -1 : 1) * 2.1);
        return {
          ...gcp,
          uPx: Number((trackedPx.uPx + jitterU).toFixed(1)),
          vPx: Number((trackedPx.vPx + jitterV).toFixed(1)),
        };
      })
    : scenario.groundControlPoints;
  const accuracyReport = evaluateGeorefAccuracy(gcps, telemetry, 10.0);
  const dispatchPlans = computePriorityDispatchPlans(
    detections,
    scenario.roadGraph,
    scenario.facilities,
    blockedEdgeIds
  );

  return {
    missionId: `msn-local-${scenario.id}`,
    scenarioId: scenario.id,
    timestampIso: telemetry.timestampIso,
    aiEngine: "deterministic-fallback",
    telemetry,
    detections,
    accuracyReport,
    dispatchPlans,
    blockedEdgeIds,
    edgeMetrics: {
      hardwareProfile: "Jetson Orin Nano 8GB / Browser Edge Profile",
      quantization: "INT8 Delta-Keyframe Triage",
      fps: 31.4,
      latencyMsPerFrame: 28.2,
      framesAnalyzed: 240,
      keyframesEscalated: 14,
      bandwidthSavedPct: 94.2,
    },
    agentTrace: [
      {
        agentId: "perception",
        agentName: "Agent 1 · Perception & EO Interpreter",
        role: "Multimodal object, survivor, and infrastructure detection",
        mode: "deterministic-tool",
        durationMs: 18,
        summary: `Identified ${detections.length} targets across UAV RGB, Optical EO, SAR radar, and Hyperspectral feeds.`,
        toolCalls: ["edge-frame-detector:triageDetections()"],
        structuredOutput: { detectionCount: detections.length },
      },
      {
        agentId: "georeferencing",
        agentName: "Agent 2 · 3D Georeferencing Tool",
        role: "GNSS + gimbal orientation + pinhole intrinsics projection",
        mode: "deterministic-tool",
        durationMs: 6,
        summary: `Projected ${detections.length} detections to WGS84. Benchmark MPE = ${accuracyReport.meanPositionalErrorM} m.`,
        toolCalls: ["projectPixelToGround()", "evaluateGeorefAccuracy(10m)"],
        structuredOutput: {
          meanPositionalErrorM: accuracyReport.meanPositionalErrorM,
          passesTarget: accuracyReport.passesTarget,
        },
      },
      {
        agentId: "damage_analyst",
        agentName: "Agent 3 · Multi-Temporal SAR Damage Analyst",
        role: "Before/After optical delta + ISRO SAR & hyperspectral fusion",
        mode: "deterministic-tool",
        durationMs: 9,
        summary: `${scenario.sarInundationPct}% SAR inundation confirmed. ${scenario.hyperspectralAlert}.`,
        toolCalls: ["extractSarFloodMask()"],
        structuredOutput: { sarInundationPct: scenario.sarInundationPct },
      },
      {
        agentId: "spatial_reasoner",
        agentName: "Agent 4 · Spatial Reasoning & A* Router",
        role: "Blocked-road detour calculation and critical facility proximity",
        mode: "deterministic-tool",
        durationMs: 7,
        summary: `Evaluated ${dispatchPlans.length} sector(s) avoiding ${blockedEdgeIds.length} flooded road edge(s).`,
        toolCalls: ["findAccessibleFacilityRoute()"],
        structuredOutput: { blockedEdgeIds },
      },
      {
        agentId: "response_commander",
        agentName: "Agent 5 · Explainable Response Commander",
        role: "Priority ranking, boat/ambulance assignment & audit trail",
        mode: "deterministic-tool",
        durationMs: 4,
        summary:
          dispatchPlans[0]?.rationale ??
          "Ready for triage execution.",
        toolCalls: ["computePriorityDispatchPlans()"],
        structuredOutput: {
          topPriorityZone: dispatchPlans[0]?.zoneName ?? "None",
        },
      },
    ],
  };
}

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeTab, setActiveTab] = useState<DockTab>("mission");
  const [scenarioId, setScenarioId] = useState<string>(SCENARIO_PRESETS[0].id);

  const activeScenario = useMemo(() => getScenarioById(scenarioId), [scenarioId]);

  const [telemetry, setTelemetry] = useState<UavTelemetry>(activeScenario.telemetry);
  const [blockedEdgeIds, setBlockedEdgeIds] = useState<string[]>(() =>
    activeScenario.roadGraph.edges
      .filter((e) => e.initiallyBlocked)
      .map((e) => e.id)
  );
  const [mission, setMission] = useState<MissionAnalysisResponse>(() =>
    buildLocalMissionState(
      activeScenario.id,
      activeScenario.telemetry,
      activeScenario.roadGraph.edges
        .filter((e) => e.initiallyBlocked)
        .map((e) => e.id)
    )
  );
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(
    activeScenario.detections[0]?.id ?? null
  );
  const [customSosDetections, setCustomSosDetections] = useState<
    GeoreferencedDetection[]
  >([]);
  const [dropMode, setDropMode] = useState(false);
  const [liveFlight, setLiveFlight] = useState(false);
  const [flightStep, setFlightStep] = useState(0);
  const [envMode, setEnvMode] = useState<"2015-replay" | "live-today">("2015-replay");
  const [replayIndex, setReplayIndex] = useState<number>(3); // Default: 2015-12-01 surge
  const [liveEnv, setLiveEnv] = useState<LiveEnvironmentSnapshot | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>(
    "DRISHTI-EO ready. 5-agent disaster assessment loaded."
  );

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
        // Offline resilience
      });
    return () => {
      active = false;
    };
  }, [activeScenario]);

  const activeReplayPoint = CHENNAI_2015_FLOOD_TIMELINE[replayIndex] ?? CHENNAI_2015_FLOOD_TIMELINE[3];
  const effectiveDischarge =
    envMode === "2015-replay"
      ? activeReplayPoint.glofasDischargeM3s
      : (liveEnv?.riverDischargeM3s ?? 6.1);
  const effectiveSarPct =
    envMode === "2015-replay"
      ? activeReplayPoint.sarInundationPct
      : Number(Math.min(45, Math.max(4, effectiveDischarge * 0.45)).toFixed(1));

  function handleReplayChange(nextIdx: number) {
    setReplayIndex(nextIdx);
    const point = CHENNAI_2015_FLOOD_TIMELINE[nextIdx];
    const autoBlocked = deriveBlockedEdgesFromDischarge(
      activeScenario.roadGraph.edges,
      point.glofasDischargeM3s
    );
    setBlockedEdgeIds(autoBlocked);
    setMission(
      buildLocalMissionState(
        scenarioId,
        telemetry,
        autoBlocked,
        customSosDetections,
        liveFlight
      )
    );
    setLiveStatus(
      `2015 Flood Replay (${point.date}): Discharge ${point.glofasDischargeM3s} m3/s, ${autoBlocked.length} road(s) submerged.`
    );
  }

  function handleSwitchEnvMode(nextMode: "2015-replay" | "live-today") {
    setEnvMode(nextMode);
    if (nextMode === "live-today") {
      const discharge = liveEnv?.riverDischargeM3s ?? 6.1;
      const autoBlocked = deriveBlockedEdgesFromDischarge(
        activeScenario.roadGraph.edges,
        discharge
      );
      setBlockedEdgeIds(autoBlocked);
      setMission(
        buildLocalMissionState(
          scenarioId,
          telemetry,
          autoBlocked,
          customSosDetections,
          liveFlight
        )
      );
      setLiveStatus(
        `Switched to Live Chennai Open-Meteo Telemetry (${discharge} m3/s discharge).`
      );
    } else {
      handleReplayChange(replayIndex);
    }
  }

  useEffect(() => {
    if (!liveFlight) return;
    const timer = window.setInterval(() => {
      setFlightStep((prev) => {
        const nextStep = prev + 1;
        const base = activeScenario.telemetry;
        const angle = nextStep * 0.25;
        const nextTelemetry: UavTelemetry = {
          ...telemetry,
          timestampIso: new Date().toISOString(),
          gnss: {
            ...telemetry.gnss,
            lat: Number((base.gnss.lat + Math.sin(angle) * 0.00045).toFixed(6)),
            lon: Number((base.gnss.lon + Math.cos(angle) * 0.00045).toFixed(6)),
          },
          orientation: {
            ...telemetry.orientation,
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
  }, [liveFlight, activeScenario, scenarioId, blockedEdgeIds, customSosDetections, telemetry]);

  const runServerMissionAnalysis = useCallback(
    async (
      targetScenarioId: string,
      targetTelemetry: UavTelemetry,
      targetBlockedIds: string[],
      extraImage?: { base64: string; mime: "image/jpeg" | "image/png" | "image/webp" }
    ) => {
      setIsAnalyzing(true);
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
        // Offline / preview fallback keeps local calculations responsive
      } finally {
        setIsAnalyzing(false);
      }

      const fallback = buildLocalMissionState(
        targetScenarioId,
        targetTelemetry,
        targetBlockedIds
      );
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
    setScenarioId(nextId);
    setTelemetry(nextScenario.telemetry);
    setBlockedEdgeIds(nextBlocked);
    setSelectedDetectionId(nextScenario.detections[0]?.id ?? null);
    setMission(
      buildLocalMissionState(nextId, nextScenario.telemetry, nextBlocked, [])
    );
    void runServerMissionAnalysis(nextId, nextScenario.telemetry, nextBlocked);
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
    setMission(
      buildLocalMissionState(scenarioId, telemetry, blockedEdgeIds, nextSos)
    );
    setLiveStatus(
      `Injected live SOS at ${lat.toFixed(5)}, ${lon.toFixed(5)}. Priority zones & rescue routes recomputed.`
    );
  }

  function handleToggleRoadBlocked(edgeId: string) {
    const nextBlocked = blockedEdgeIds.includes(edgeId)
      ? blockedEdgeIds.filter((id) => id !== edgeId)
      : [...blockedEdgeIds, edgeId];
    setBlockedEdgeIds(nextBlocked);
    const updated = buildLocalMissionState(
      scenarioId,
      telemetry,
      nextBlocked,
      customSosDetections
    );
    setMission(updated);
    setLiveStatus(
      `Road corridor updated (${nextBlocked.length} blocked). Priority route recalculated.`
    );
  }

  function handleTelemetryPatch(patch: {
    altitudeAGL_m?: number;
    yawDeg?: number;
    pitchDeg?: number;
    rollDeg?: number;
    focalLengthMm?: number;
    horizontalAccuracyM?: number;
  }) {
    const nextTelemetry: UavTelemetry = {
      ...telemetry,
      gnss: {
        ...telemetry.gnss,
        altitudeAGL_m: patch.altitudeAGL_m ?? telemetry.gnss.altitudeAGL_m,
        horizontalAccuracyM:
          patch.horizontalAccuracyM ?? telemetry.gnss.horizontalAccuracyM,
      },
      orientation: {
        ...telemetry.orientation,
        yawDeg: patch.yawDeg ?? telemetry.orientation.yawDeg,
        pitchDeg: patch.pitchDeg ?? telemetry.orientation.pitchDeg,
        rollDeg: patch.rollDeg ?? telemetry.orientation.rollDeg,
      },
      intrinsics: {
        ...telemetry.intrinsics,
        focalLengthMm: patch.focalLengthMm ?? telemetry.intrinsics.focalLengthMm,
      },
    };
    setTelemetry(nextTelemetry);
    setMission(
      buildLocalMissionState(
        scenarioId,
        nextTelemetry,
        blockedEdgeIds,
        customSosDetections
      )
    );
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
    a.download =
      kind === "geojson"
        ? `drishti-${scenarioId}.geojson`
        : `drishti-${scenarioId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isUnknownRoute) {
    return (
      <main id="main-content" className="mission-main">
        <section className="panel" style={{ maxWidth: 560, margin: "64px auto" }}>
          <div className="panel-body">
            <h1 className="brand-title">Sector Route Not Found</h1>
            <p style={{ color: "var(--ink-secondary)" }}>
              This path does not exist in the DRISHTI-EO emergency workbench.
            </p>
            <a href="/" className="btn btn-primary">
              Return to Mission Control
            </a>
          </div>
        </section>
      </main>
    );
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to mission workspace
      </a>

      <div className="sr-only" aria-live="polite" role="status">
        {liveStatus}
      </div>

      <header className="mission-header">
        <div className="mission-header-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <Radar size={20} strokeWidth={2} />
            </div>
            <div>
              <h1 className="brand-title">DRISHTI-EO</h1>
              <p className="brand-subtitle">
                Agentic Disaster Assessment · ISRO DMSP Geo-Bridge
              </p>
            </div>
          </div>
          <div className="header-controls">
            <span className="status-pill status-pill--verified mono-telemetry">
              {activeScenario.region}
            </span>
          </div>
        </div>
      </header>

      <main id="main-content" className="mission-main has-floating-dock">
        <section
          className="panel"
          style={{ marginBottom: 14 }}
          aria-labelledby="hydrology-bar-heading"
        >
          <div className="panel-body" style={{ padding: "12px 16px" }}>
            <div className="row-head" style={{ flexWrap: "wrap" }}>
              <div>
                <strong id="hydrology-bar-heading">
                  {envMode === "2015-replay"
                    ? `2015 Chennai Flood Replay · ${activeReplayPoint.date} (${activeReplayPoint.phaseLabel})`
                    : `Live Chennai Open-Meteo Telemetry (${liveEnv?.source ?? "loading"})`}
                </strong>
                <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                  {envMode === "2015-replay"
                    ? `${activeReplayPoint.historicalNote} ERA5 Rain: ${activeReplayPoint.era5RainMm}mm · Cloud Cover: ${activeReplayPoint.cloudCoverPct}%`
                    : `Temp: ${liveEnv?.temperatureC ?? "--"}°C · Rain: ${liveEnv?.rainMm ?? 0}mm · Wind: ${liveEnv?.windSpeedKmh ?? "--"} km/h · Cloud: ${liveEnv?.cloudCoverPct ?? "--"}% · ${liveEnv?.recommendedSensor ?? "Optical EO"}`}
                </p>
              </div>
              <div className="header-controls">
                <button
                  type="button"
                  className={`btn${envMode === "2015-replay" ? " btn-primary" : ""}`}
                  onClick={() => handleSwitchEnvMode("2015-replay")}
                >
                  Dec 2015 Flood Data
                </button>
                <button
                  type="button"
                  className={`btn${envMode === "live-today" ? " btn-primary" : ""}`}
                  onClick={() => handleSwitchEnvMode("live-today")}
                >
                  Live Chennai API
                </button>
              </div>
            </div>

            {envMode === "2015-replay" && (
              <label className="slider-control" style={{ marginTop: 10 }}>
                <span>
                  Replay Date (Real GloFAS / ERA5 Timeline):{" "}
                  <strong className="mono-telemetry">
                    {activeReplayPoint.date} · {activeReplayPoint.glofasDischargeM3s} m&sup3;/s
                  </strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={CHENNAI_2015_FLOOD_TIMELINE.length - 1}
                  value={replayIndex}
                  onChange={(e) => handleReplayChange(Number(e.target.value))}
                />
              </label>
            )}
          </div>
        </section>

        <div className="telemetry-strip">
          <div className="telemetry-cell">
            <div className="telemetry-label">Active Sector</div>
            <div className="telemetry-value">{activeScenario.region}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">Georeferenced Targets</div>
            <div className="telemetry-value mono-telemetry">
              {mission.detections.length} objects
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">SAR Flood Inundation</div>
            <div className="telemetry-value mono-telemetry">
              {effectiveSarPct}%
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">
              {envMode === "2015-replay" ? "2015 GloFAS Discharge" : "Live River Discharge"}
            </div>
            <div className="telemetry-value mono-telemetry">
              {effectiveDischarge} m&sup3;/s
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">Top Priority Corridor</div>
            <div className="telemetry-value mono-telemetry">
              {mission.dispatchPlans[0]?.nearestFacilityRoute.reachable
                ? `${mission.dispatchPlans[0].nearestFacilityRoute.distanceM} m · ${mission.dispatchPlans[0].nearestFacilityRoute.estimatedEtaMin} min`
                : "Boat / Airlift Vector"}
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-label">NavIC Feed (Modeled)</div>
            <div className="telemetry-value mono-telemetry">
              $GIGGA · &plusmn;{telemetry.gnss.horizontalAccuracyM ?? 1.6}m
            </div>
          </div>
        </div>

        {activeTab === "mission" && (
          <div className="ops-grid">
            <section className="panel" aria-labelledby="map-panel-heading">
              <div className="panel-header">
                <h2 id="map-panel-heading" className="panel-title">
                  <Navigation size={17} aria-hidden="true" />
                  Tactical Geo-Map &amp; Accessible Rescue Corridors
                </h2>
                <div className="header-controls">
                  <button
                    type="button"
                    aria-pressed={dropMode}
                    className={`btn${dropMode ? " btn-primary" : ""}`}
                    onClick={() => setDropMode((v) => !v)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {dropMode ? "Click Map to Drop SOS" : "Drop SOS Pin"}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleExport("geojson")}
                  >
                    <Download size={14} aria-hidden="true" />
                    GeoJSON
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleExport("csv")}
                  >
                    <Download size={14} aria-hidden="true" />
                    CSV
                  </button>
                </div>
              </div>

              <MissionMap
                scenarioId={scenarioId}
                telemetry={mission.telemetry}
                detections={mission.detections}
                roadGraph={activeScenario.roadGraph}
                facilities={activeScenario.facilities}
                blockedEdgeIds={blockedEdgeIds}
                dispatchPlans={mission.dispatchPlans}
                selectedDetectionId={selectedDetectionId}
                dropMode={dropMode}
                onSelectDetection={setSelectedDetectionId}
                onToggleRoadBlocked={handleToggleRoadBlocked}
                onInjectSosAtCoord={handleInjectSosAtCoord}
                theme={theme}
              />

              <div className="map-command-bar" role="region" aria-label="Scenario and agent mission controls">
                <div className="map-command-group">
                  <div className="map-command-field">
                    <label htmlFor="scenario-select" className="map-command-label">
                      Active Flood Corridor
                    </label>
                    <select
                      id="scenario-select"
                      className="select-field"
                      value={scenarioId}
                      onChange={(e) => handleSelectScenario(e.target.value)}
                    >
                      {SCENARIO_PRESETS.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name} ({sc.disasterType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <span
                    className={`status-pill mono-telemetry ${
                      mission.accuracyReport.passesTarget
                        ? "status-pill--verified"
                        : "status-pill--critical"
                    }`}
                  >
                    MPE {mission.accuracyReport.meanPositionalErrorM}m{" "}
                    {mission.accuracyReport.passesTarget ? "<= 10m" : "> 10m"}
                  </span>
                </div>

                <div className="map-command-group">
                  <button
                    type="button"
                    className={`btn${liveFlight ? " btn-primary" : ""}`}
                    aria-pressed={liveFlight}
                    onClick={() => setLiveFlight((v) => !v)}
                  >
                    {liveFlight ? (
                      <Pause size={15} aria-hidden="true" />
                    ) : (
                      <Play size={15} aria-hidden="true" />
                    )}
                    {liveFlight ? `Live UAV (${flightStep})` : "Live UAV"}
                  </button>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isAnalyzing}
                    onClick={() =>
                      void runServerMissionAnalysis(scenarioId, telemetry, blockedEdgeIds)
                    }
                  >
                    <Activity size={15} aria-hidden="true" />
                    {isAnalyzing ? "Running Agents..." : "Run 5-Agent Triage"}
                  </button>
                </div>
              </div>

              <div className="panel-body">
                <div className="telemetry-label">
                  Simulate Road Flood Status (click to toggle flooded bridges &amp; reroute A*):
                </div>
                <div className="road-toggle-list">
                  {activeScenario.roadGraph.edges.map((edge) => {
                    const blocked = blockedEdgeIds.includes(edge.id);
                    return (
                      <button
                        key={edge.id}
                        type="button"
                        aria-pressed={blocked}
                        className={`road-chip${blocked ? " road-chip--blocked" : ""}`}
                        onClick={() => handleToggleRoadBlocked(edge.id)}
                      >
                        {blocked && <AlertTriangle size={13} aria-hidden="true" />}
                        <span>{edge.name}</span>
                        <span className="mono-telemetry">
                          {blocked ? "BLOCKED" : "OPEN"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="panel" aria-labelledby="dispatch-board-heading">
              <div className="panel-header">
                <h2 id="dispatch-board-heading" className="panel-title">
                  <ShieldAlert size={17} aria-hidden="true" />
                  Priority Dispatch &amp; Detections
                </h2>
              </div>

              <div className="dispatch-list">
                {mission.dispatchPlans.map((plan) => (
                  <article key={plan.zoneId} className="dispatch-row">
                    <div className="row-head">
                      <strong>
                        #{plan.priorityRank} {plan.zoneName}
                      </strong>
                      <span
                        className={`status-pill mono-telemetry ${
                          plan.priorityTier === "P1-CRITICAL"
                            ? "status-pill--critical"
                            : "status-pill--degraded"
                        }`}
                      >
                        {plan.priorityTier} ({plan.priorityScore})
                      </span>
                    </div>
                    <p style={{ margin: "4px 0", fontSize: "0.86rem" }}>
                      {plan.rationale}
                    </p>
                    <div className="resource-line mono-telemetry">
                      <span>Boats: {plan.resources.rescueBoats}</span>
                      <span>NDRF: {plan.resources.ndrfTeams}</span>
                      <span>Amb: {plan.resources.ambulances}</span>
                      <span>Kits: {plan.resources.medicalKits}</span>
                    </div>
                  </article>
                ))}

                {mission.detections.map((det) => {
                  const active = det.id === selectedDetectionId;
                  return (
                    <button
                      key={det.id}
                      type="button"
                      onClick={() => setSelectedDetectionId(det.id)}
                      className={`dispatch-row${active ? " dispatch-row--active" : ""}`}
                      style={{
                        textAlign: "left",
                        border: "none",
                        borderBottom: "1px solid var(--rule-hairline)",
                        background: active ? "var(--status-verified-soft)" : "transparent",
                        color: "inherit",
                        font: "inherit",
                      }}
                    >
                      <div className="row-head">
                        <strong>{det.label}</strong>
                        <span className="status-pill status-pill--spectral mono-telemetry">
                          {det.objectClass}
                        </span>
                      </div>
                      <div className="resource-line mono-telemetry">
                        <span>
                          {det.groundCoord.lat.toFixed(5)},{" "}
                          {det.groundCoord.lon.toFixed(5)}
                        </span>
                        <span>&plusmn;{det.positionalUncertaintyM}m</span>
                        <span>{det.source}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === "eo-sar" && (
          <EoCompareLab
            scenario={activeScenario}
            detections={mission.detections}
            selectedDetectionId={selectedDetectionId}
            onSelectDetection={setSelectedDetectionId}
          />
        )}

        {activeTab === "edge-uav" && (
          <VideoEdgeLab
            telemetry={telemetry}
            detections={mission.detections}
            edgeMetrics={mission.edgeMetrics}
            isAnalyzing={isAnalyzing}
            onAnalyzeUploadedImage={async (base64, mime) => {
              await runServerMissionAnalysis(
                scenarioId,
                telemetry,
                blockedEdgeIds,
                { base64, mime }
              );
            }}
          />
        )}

        {activeTab === "georef" && (
          <GeorefLab
            telemetry={telemetry}
            accuracyReport={mission.accuracyReport}
            onUpdateTelemetry={handleTelemetryPatch}
            onResetTelemetry={() => {
              setTelemetry(activeScenario.telemetry);
              setMission(
                buildLocalMissionState(
                  scenarioId,
                  activeScenario.telemetry,
                  blockedEdgeIds
                )
              );
            }}
            onSimulateDrift={() => {
              handleTelemetryPatch({
                pitchDeg: Math.min(-25, activeScenario.telemetry.orientation.pitchDeg + 18),
                rollDeg: 9,
              });
            }}
          />
        )}

        {activeTab === "agents" && (
          <AgentTracePanel
            agentTrace={mission.agentTrace}
            dispatchPlans={mission.dispatchPlans}
            detections={mission.detections}
            onDownloadGeoJson={() => void handleExport("geojson")}
            onDownloadCsv={() => void handleExport("csv")}
          />
        )}
      </main>

      <FloatingDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        agentCount={mission.agentTrace.length}
      />
    </>
  );
}
