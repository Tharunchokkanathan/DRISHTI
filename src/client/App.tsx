import { Activity, AlertTriangle, Download, Navigation, Pause, Play, Plus } from "lucide-react";
import { SCENARIO_PRESETS } from "../core/scenarios.js";
import { AgentTracePanel } from "./components/AgentTracePanel.js";
import { EoCompareLab } from "./components/EoCompareLab.js";
import { ErrorBoundary } from "./components/ErrorBoundary.js";
import { FloatingDock } from "./components/FloatingDock.js";
import { GeorefLab } from "./components/GeorefLab.js";
import { HydrologyReplayBar } from "./components/HydrologyReplayBar.js";
import { MissionHeader } from "./components/MissionHeader.js";
import { MissionMap } from "./components/MissionMap.js";
import { PriorityDispatchBoard } from "./components/PriorityDispatchBoard.js";
import { ResponderAssistantPanel } from "./components/ResponderAssistantPanel.js";
import { TelemetryRibbon } from "./components/TelemetryRibbon.js";
import { VideoEdgeLab } from "./components/VideoEdgeLab.js";
import { useMissionController } from "./hooks/useMissionController.js";

/** Primary DRISHTI-EO workstation shell delegating state to useMissionController. */
export function App() {
  const ctrl = useMissionController();

  if (ctrl.isUnknownRoute) {
    return (
      <main id="main-content" className="mission-main" tabIndex={-1}>
        <section className="panel panel-narrow">
          <div className="panel-body">
            <h1 className="brand-title">Sector Route Not Found</h1>
            <p className="muted-copy">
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
    <ErrorBoundary>
      <a href="#main-content" className="skip-link">
        Skip to mission workspace
      </a>

      <output className="sr-only" aria-live="polite">
        {ctrl.liveStatus}
      </output>

      <MissionHeader
        region={ctrl.activeScenario.region}
        personaLabel={ctrl.assistantReply.personaLabel}
      />

      <main id="main-content" className="mission-main has-floating-dock" tabIndex={-1}>
        <HydrologyReplayBar
          envMode={ctrl.envMode}
          replayIndex={ctrl.replayIndex}
          activeReplayPoint={ctrl.activeReplayPoint}
          liveEnv={ctrl.liveEnv}
          onSwitchEnvMode={ctrl.handleSwitchEnvMode}
          onReplayChange={ctrl.handleReplayChange}
        />

        <TelemetryRibbon
          region={ctrl.activeScenario.region}
          detectionCount={ctrl.mission.detections.length}
          effectiveSarPct={ctrl.effectiveSarPct}
          envMode={ctrl.envMode}
          effectiveDischarge={ctrl.effectiveDischarge}
          topRoute={ctrl.mission.dispatchPlans[0]?.nearestFacilityRoute}
          navicAccuracyM={ctrl.telemetry.gnss.horizontalAccuracyM}
        />

        {ctrl.activeTab === "mission" && (
          <>
            <ResponderAssistantPanel
              persona={ctrl.persona}
              vehicleClearance={ctrl.vehicleClearance}
              question={ctrl.assistantQuestion}
              recommendation={ctrl.assistantReply}
              isAsking={ctrl.isAskingAssistant}
              onPersonaChange={ctrl.handlePersonaChange}
              onVehicleChange={ctrl.handleVehicleChange}
              onQuestionChange={ctrl.setAssistantQuestion}
              onSubmitQuestion={ctrl.handleAskAssistant}
            />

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
                      aria-pressed={ctrl.dropMode}
                      className={`btn${ctrl.dropMode ? " btn-primary" : ""}`}
                      onClick={() => ctrl.setDropMode((v) => !v)}
                    >
                      <Plus size={14} aria-hidden="true" />
                      {ctrl.dropMode ? "Click Map to Drop SOS" : "Drop SOS Pin"}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void ctrl.handleExport("geojson")}
                    >
                      <Download size={14} aria-hidden="true" />
                      GeoJSON
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void ctrl.handleExport("csv")}
                    >
                      <Download size={14} aria-hidden="true" />
                      CSV
                    </button>
                  </div>
                </div>

                <MissionMap
                  scenarioId={ctrl.scenarioId}
                  telemetry={ctrl.mission.telemetry}
                  detections={ctrl.mission.detections}
                  roadGraph={ctrl.activeScenario.roadGraph}
                  facilities={ctrl.activeScenario.facilities}
                  blockedEdgeIds={ctrl.blockedEdgeIds}
                  dispatchPlans={ctrl.mission.dispatchPlans}
                  selectedDetectionId={ctrl.selectedDetectionId}
                  dropMode={ctrl.dropMode}
                  onSelectDetection={ctrl.setSelectedDetectionId}
                  onToggleRoadBlocked={ctrl.handleToggleRoadBlocked}
                  onInjectSosAtCoord={ctrl.handleInjectSosAtCoord}
                  theme={ctrl.theme}
                />

                <section
                  className="map-command-bar"
                  aria-label="Scenario and agent mission controls"
                >
                  <div className="map-command-group">
                    <div className="map-command-field">
                      <label htmlFor="scenario-select" className="map-command-label">
                        Active Flood Corridor
                      </label>
                      <select
                        id="scenario-select"
                        className="select-field"
                        value={ctrl.scenarioId}
                        onChange={(e) => ctrl.handleSelectScenario(e.target.value)}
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
                        ctrl.mission.accuracyReport.passesTarget
                          ? "status-pill--verified"
                          : "status-pill--critical"
                      }`}
                    >
                      MPE {ctrl.mission.accuracyReport.meanPositionalErrorM}m{" "}
                      {ctrl.mission.accuracyReport.passesTarget ? "<= 10m" : "> 10m"}
                    </span>
                  </div>

                  <div className="map-command-group">
                    <button
                      type="button"
                      className={`btn${ctrl.liveFlight ? " btn-primary" : ""}`}
                      aria-pressed={ctrl.liveFlight}
                      onClick={ctrl.toggleLiveFlight}
                    >
                      {ctrl.liveFlight ? (
                        <Pause size={15} aria-hidden="true" />
                      ) : (
                        <Play size={15} aria-hidden="true" />
                      )}
                      {ctrl.liveFlight ? `Live UAV (${ctrl.flightStep})` : "Live UAV"}
                    </button>

                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={ctrl.isAnalyzing}
                      onClick={() =>
                        void ctrl.runServerMissionAnalysis(
                          ctrl.scenarioId,
                          ctrl.telemetry,
                          ctrl.blockedEdgeIds
                        )
                      }
                    >
                      <Activity size={15} aria-hidden="true" />
                      {ctrl.isAnalyzing ? "Running Agents..." : "Run 5-Agent Triage"}
                    </button>
                  </div>
                </section>

                <div className="panel-body">
                  <div className="telemetry-label">
                    Simulate Road Flood Status (click to toggle flooded bridges &amp; reroute A*):
                  </div>
                  <div className="road-toggle-list">
                    {ctrl.activeScenario.roadGraph.edges.map((edge) => {
                      const blocked = ctrl.blockedEdgeIds.includes(edge.id);
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          aria-pressed={blocked}
                          className={`road-chip${blocked ? " road-chip--blocked" : ""}`}
                          onClick={() => ctrl.handleToggleRoadBlocked(edge.id)}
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

              <PriorityDispatchBoard
                dispatchPlans={ctrl.mission.dispatchPlans}
                resourcePool={ctrl.mission.resourcePool}
                detections={ctrl.mission.detections}
                selectedDetectionId={ctrl.selectedDetectionId}
                onSelectDetection={ctrl.setSelectedDetectionId}
              />
            </div>
          </>
        )}

        {ctrl.activeTab === "eo-sar" && (
          <EoCompareLab
            scenario={ctrl.activeScenario}
            detections={ctrl.mission.detections}
            selectedDetectionId={ctrl.selectedDetectionId}
            onSelectDetection={ctrl.setSelectedDetectionId}
          />
        )}

        {ctrl.activeTab === "edge-uav" && (
          <VideoEdgeLab
            telemetry={ctrl.telemetry}
            detections={ctrl.mission.detections}
            edgeMetrics={ctrl.mission.edgeMetrics}
            isAnalyzing={ctrl.isAnalyzing}
            onAnalyzeUploadedImage={async (base64, mime) => {
              await ctrl.runServerMissionAnalysis(
                ctrl.scenarioId,
                ctrl.telemetry,
                ctrl.blockedEdgeIds,
                { base64, mime }
              );
            }}
          />
        )}

        {ctrl.activeTab === "georef" && (
          <GeorefLab
            telemetry={ctrl.telemetry}
            accuracyReport={ctrl.mission.accuracyReport}
            onUpdateTelemetry={ctrl.handleTelemetryPatch}
            onResetTelemetry={ctrl.handleResetTelemetry}
            onSimulateDrift={ctrl.handleSimulateDrift}
          />
        )}

        {ctrl.activeTab === "agents" && (
          <AgentTracePanel
            agentTrace={ctrl.mission.agentTrace}
            dispatchPlans={ctrl.mission.dispatchPlans}
            detections={ctrl.mission.detections}
            onDownloadGeoJson={() => void ctrl.handleExport("geojson")}
            onDownloadCsv={() => void ctrl.handleExport("csv")}
          />
        )}
      </main>

      <FloatingDock
        activeTab={ctrl.activeTab}
        onSelectTab={ctrl.setActiveTab}
        theme={ctrl.theme}
        onToggleTheme={ctrl.toggleTheme}
        agentCount={ctrl.mission.agentTrace.length}
      />
    </ErrorBoundary>
  );
}
