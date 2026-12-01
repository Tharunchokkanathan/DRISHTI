import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CHENNAI_2015_FLOOD_TIMELINE } from "../src/core/chennaiFlood2015.js";
import { evaluateResponderDecision } from "../src/core/contextAssistant.js";
import { buildLocalMissionState } from "../src/core/missionBuilder.js";
import { getScenarioById } from "../src/core/scenarios.js";
import { AgentTracePanel } from "../src/client/components/AgentTracePanel.js";
import { ErrorBoundary } from "../src/client/components/ErrorBoundary.js";
import { FloatingDock } from "../src/client/components/FloatingDock.js";
import { HydrologyReplayBar } from "../src/client/components/HydrologyReplayBar.js";
import { MissionHeader } from "../src/client/components/MissionHeader.js";
import { PriorityDispatchBoard } from "../src/client/components/PriorityDispatchBoard.js";
import { ResponderAssistantPanel } from "../src/client/components/ResponderAssistantPanel.js";
import { TelemetryRibbon } from "../src/client/components/TelemetryRibbon.js";

describe("DRISHTI-EO UI Accessibility & Component Semantics", () => {
  it("renders accessible landmarks, ARIA attributes, persona controls, and dock tablist", () => {
    const scenario = getScenarioById("adyar-surge");
    const mission = buildLocalMissionState(scenario.id, scenario.telemetry, ["e-adyar-kottur"]);
    const recommendation = evaluateResponderDecision({
      scenarioId: scenario.id,
      persona: "ndrf_rescue",
      vehicleClearance: "rescue_boat",
      question: "Deploy boats?",
      riverDischargeM3s: 172.78,
      cloudCoverPct: 96,
      blockedEdgeIds: ["e-adyar-kottur"],
    });

    const html = renderToStaticMarkup(
      <ErrorBoundary>
        <MissionHeader
          region={scenario.region}
          personaLabel={recommendation.personaLabel}
        />
        <HydrologyReplayBar
          envMode="2015-replay"
          replayIndex={3}
          activeReplayPoint={CHENNAI_2015_FLOOD_TIMELINE[3]}
          liveEnv={null}
          onSwitchEnvMode={() => {}}
          onReplayChange={() => {}}
        />
        <TelemetryRibbon
          region={scenario.region}
          detectionCount={mission.detections.length}
          effectiveSarPct={61.4}
          envMode="2015-replay"
          effectiveDischarge={172.78}
          topRoute={mission.dispatchPlans[0]?.nearestFacilityRoute}
          navicAccuracyM={scenario.telemetry.gnss.horizontalAccuracyM}
        />
        <ResponderAssistantPanel
          persona="ndrf_rescue"
          vehicleClearance="rescue_boat"
          question="Is route clear?"
          recommendation={recommendation}
          isAsking={false}
          onPersonaChange={() => {}}
          onVehicleChange={() => {}}
          onQuestionChange={() => {}}
          onSubmitQuestion={async () => {}}
        />
        <PriorityDispatchBoard
          dispatchPlans={mission.dispatchPlans}
          resourcePool={mission.resourcePool}
          detections={mission.detections}
          selectedDetectionId={mission.detections[0]?.id ?? null}
          onSelectDetection={() => {}}
        />
        <AgentTracePanel
          agentTrace={mission.agentTrace}
          dispatchPlans={mission.dispatchPlans}
          detections={mission.detections}
          onDownloadGeoJson={() => {}}
          onDownloadCsv={() => {}}
        />
        <FloatingDock
          activeTab="mission"
          onSelectTab={() => {}}
          theme="dark"
          onToggleTheme={() => {}}
          agentCount={5}
        />
      </ErrorBoundary>
    );

    expect(html).toContain("<header");
    expect(html).toContain('id="persona-select"');
    expect(html).toContain('id="vehicle-select"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("2015 Chennai Flood Replay");
    expect(html).toContain("VERDICT:");
  });
});
