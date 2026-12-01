import { buildLocalMissionState } from "./missionBuilder.js";
import { getScenarioById } from "./scenarios.js";
import type {
  AssistantContextInput,
  AssistantRecommendation,
  ResponderPersona,
  VehicleClearance,
} from "./types.js";

export const RESPONDER_PERSONAS: Array<{
  id: ResponderPersona;
  label: string;
  focus: string;
}> = [
  {
    id: "ndrf_rescue",
    label: "NDRF Swift-Water Rescue",
    focus: "Life-safety extraction, boat staging & submerged roof priorities",
  },
  {
    id: "ambulance_medical",
    label: "108 Trauma & Medical Dispatch",
    focus: "Dry-axle hospital corridors, triage load & trauma ETA",
  },
  {
    id: "gis_analyst",
    label: "ISRO / UAV GIS Analyst",
    focus: "MPE <= 10m photogrammetric gate, NavIC HDOP & SAR cloud bypass",
  },
  {
    id: "incident_commander",
    label: "District Incident Commander",
    focus: "Multi-sector force allocation, outflow risk & inter-agency coordination",
  },
];

export const VEHICLE_CLEARANCES: Array<{
  id: VehicleClearance;
  label: string;
  maxSafeDischargeM3s: number;
}> = [
  {
    id: "rescue_boat",
    label: "Inflatable Rescue Boat",
    maxSafeDischargeM3s: 350,
  },
  {
    id: "ambulance_4x4",
    label: "4x4 High-Clearance Ambulance",
    maxSafeDischargeM3s: 135,
  },
  {
    id: "heavy_truck_10t",
    label: "Heavy 10T Fire / Relief Tender",
    maxSafeDischargeM3s: 90,
  },
];

export const ASSISTANT_QUICK_PROMPTS: string[] = [
  "Is our current corridor safe for this vehicle right now?",
  "Why does Sector #1 outrank other zones?",
  "Should we switch from Optical EO to SAR radar?",
  "Verify <=10m georeferencing & NavIC confidence before dispatch",
];

function getPersonaMeta(persona: ResponderPersona) {
  return (
    RESPONDER_PERSONAS.find((p) => p.id === persona) ?? RESPONDER_PERSONAS[0]
  );
}

function getVehicleMeta(vehicle: VehicleClearance) {
  return (
    VEHICLE_CLEARANCES.find((v) => v.id === vehicle) ?? VEHICLE_CLEARANCES[0]
  );
}

/**
 * Deterministic context-aware tactical decision engine evaluating mission telemetry,
 * hydrological discharge thresholds, cloud occlusion, responder role, and vehicle limits.
 */
export function evaluateResponderDecision(
  input: AssistantContextInput
): AssistantRecommendation {
  const scenario = getScenarioById(input.scenarioId);
  const telemetry = input.telemetry ?? scenario.telemetry;
  const localMission = buildLocalMissionState(
    scenario.id,
    telemetry,
    input.blockedEdgeIds
  );

  const detections = input.detections ?? localMission.detections;
  const accuracy = input.accuracyReport ?? localMission.accuracyReport;
  const plans = input.dispatchPlans ?? localMission.dispatchPlans;
  const topPlan = plans[0];

  const personaMeta = getPersonaMeta(input.persona);
  const vehicleMeta = getVehicleMeta(input.vehicleClearance);

  const sensorDirective =
    input.cloudCoverPct >= 55
      ? `Mandatory SAR Radar Primary (${input.cloudCoverPct}% cloud occludes Optical EO)`
      : `Dual Optical EO + UAV RGB (${input.cloudCoverPct}% clear sky window)`;

  const dischargeExceedsVehicle =
    input.riverDischargeM3s > vehicleMeta.maxSafeDischargeM3s;
  const route = topPlan?.nearestFacilityRoute;
  const routeReachable = Boolean(route?.reachable);

  let verdictBadge: AssistantRecommendation["verdictBadge"] = "GO";
  if (!accuracy.passesTarget && input.persona === "gis_analyst") {
    verdictBadge = "CAUTION";
  } else if (!routeReachable || dischargeExceedsVehicle) {
    verdictBadge =
      input.vehicleClearance === "rescue_boat" ? "CAUTION" : "REROUTE";
  } else if (input.blockedEdgeIds.length > 0) {
    verdictBadge = "CAUTION";
  }

  const recommendedCorridor = !topPlan
    ? "Awaiting incident telemetry"
    : routeReachable && !dischargeExceedsVehicle
      ? `${route?.targetFacility?.name ?? "Staging Hub"} · ${route?.distanceM ?? 0} m (~${route?.estimatedEtaMin ?? 0} min, detour ${route?.detourFactor ?? 1}x)`
      : `Water / Boat Transfer Corridor · ${route?.distanceM ?? 0} m direct vector (${input.blockedEdgeIds.length} flooded segments bypassed)`;

  const qLower = input.question.toLowerCase();
  const rationalePoints: string[] = [];

  rationalePoints.push(
    `Hydrology Gate: ${input.riverDischargeM3s.toFixed(2)} m3/s river discharge vs ${vehicleMeta.label} limit (${vehicleMeta.maxSafeDischargeM3s} m3/s).`
  );

  if (topPlan) {
    rationalePoints.push(
      `Priority Sector #1 (${topPlan.zoneName}, ${topPlan.priorityTier} ${topPlan.priorityScore}/100): ${topPlan.affectedPeopleCount} person cluster(s), ${topPlan.damagedStructuresCount} structural alert(s).`
    );
  }

  rationalePoints.push(
    `Georef & NavIC Confidence: MPE ${accuracy.meanPositionalErrorM}m (${accuracy.passesTarget ? "PASS <= 10m" : "WARN > 10m"}) across ${detections.length} objects; GNSS +/-${telemetry.gnss.horizontalAccuracyM ?? 1.6}m.`
  );

  let headline = "";
  let answerText = "";

  if (qLower.includes("sar") || qLower.includes("cloud") || qLower.includes("optical")) {
    headline =
      input.cloudCoverPct >= 55
        ? `Switch EO Payload to RISAT SAR (${input.cloudCoverPct}% Cloud)`
        : `Clear Optical EO Window Active (${input.cloudCoverPct}% Cloud)`;
    answerText =
      input.cloudCoverPct >= 55
        ? `For ${personaMeta.label}: Current cloud cover (${input.cloudCoverPct}%) blocks passive Optical EO. Use C/X-band SAR backscatter mask (${scenario.sarInundationPct}% inundation baseline) paired with low-altitude UAV RGB (${telemetry.gnss.altitudeAGL_m}m AGL) to map survivors around ${topPlan?.zoneName ?? scenario.region}.`
        : `For ${personaMeta.label}: Cloud cover is ${input.cloudCoverPct}%, allowing direct Optical EO + UAV RGB inspection while retaining SAR water boundaries for embankment verification.`;
  } else if (
    qLower.includes("mpe") ||
    qLower.includes("georef") ||
    qLower.includes("navic") ||
    qLower.includes("accuracy")
  ) {
    headline = accuracy.passesTarget
      ? `Georeferencing Calibrated: ${accuracy.meanPositionalErrorM}m <= 10m Gate`
      : `Recalibrate Gimbal: MPE ${accuracy.meanPositionalErrorM}m Exceeds 10m Limit`;
    answerText = `${personaMeta.label} check: Benchmarked MPE is ${accuracy.meanPositionalErrorM}m (RMSE ${accuracy.rmseM}m, max ${accuracy.maxErrorM}m) at ${telemetry.gnss.altitudeAGL_m}m AGL, pitch ${telemetry.orientation.pitchDeg} deg, yaw ${telemetry.orientation.yawDeg} deg. ${accuracy.passesTarget ? "Coordinates meet sub-10m dispatch tolerance for rescue pinpointing." : "Halt automated coordinate push and recalibrate pitch/yaw or NavIC HDOP before dispatching units."}`;
  } else if (qLower.includes("rank") || qLower.includes("why") || qLower.includes("sector")) {
    headline = topPlan
      ? `Sector #1 ${topPlan.zoneName} (${topPlan.priorityScore}/100)`
      : `Priority Ranking Active (${plans.length} Sectors)`;
    answerText = topPlan
      ? `For ${personaMeta.label}: ${topPlan.zoneName} ranks #1 because it combines ${topPlan.affectedPeopleCount} exposed civilian cluster(s), ${topPlan.damagedStructuresCount} damaged structure(s), and ${input.blockedEdgeIds.length} flooded road disruption(s). Dispatch allocation: ${topPlan.resources.rescueBoats} boat(s), ${topPlan.resources.ndrfTeams} NDRF team(s), ${topPlan.resources.ambulances} ambulance(s).`
      : `No active clusters found in ${scenario.name}.`;
  } else {
    if (input.persona === "ambulance_medical") {
      headline =
        verdictBadge === "GO" || verdictBadge === "CAUTION"
          ? `Medical Dispatch Ready via ${route?.targetFacility?.name ?? "Trauma Hub"}`
          : `Ambulance Corridor Flooded — Stage Boat Transfer`;
      answerText = `As ${personaMeta.label} operating ${vehicleMeta.label}: ${
        dischargeExceedsVehicle || !routeReachable
          ? `Adyar discharge (${input.riverDischargeM3s.toFixed(1)} m3/s) exceeds safe axle clearance (${vehicleMeta.maxSafeDischargeM3s} m3/s) across ${input.blockedEdgeIds.length} submerged edge(s). Hold ambulance at dry staging perimeter (${route?.targetFacility?.name ?? "closest open hub"}) and shuttle patients out via NDRF rescue boat.`
          : `Primary route to ${route?.targetFacility?.name ?? "trauma center"} is passable (~${route?.estimatedEtaMin ?? 0} min ETA, ${route?.distanceM ?? 0}m) with ${topPlan?.resources.ambulances ?? 1} ambulance(s) and ${topPlan?.resources.medicalKits ?? 2} medical kits assigned.`
      }`;
    } else if (input.persona === "gis_analyst") {
      headline = `EO/GIS Brief: ${accuracy.meanPositionalErrorM}m MPE · ${sensorDirective.split(" ")[0]} Active`;
      answerText = `As ${personaMeta.label}: Photogrammetric error is ${accuracy.meanPositionalErrorM}m (threshold 10m), NavIC modeled uncertainty is +/-${telemetry.gnss.horizontalAccuracyM ?? 1.6}m, and ${detections.length} targets are exported cleanly to GeoJSON/CSV. ${sensorDirective}.`;
    } else if (input.persona === "incident_commander") {
      headline = `Command Directive (${verdictBadge}): Deploy to ${topPlan?.zoneName ?? scenario.region}`;
      answerText = `Command Brief for ${scenario.name}: River flow is ${input.riverDischargeM3s.toFixed(1)} m3/s with ${input.blockedEdgeIds.length} flooded road edges. Prioritize ${topPlan?.zoneName ?? "Sector 1"} with ${topPlan?.resources.rescueBoats ?? 1} boats, ${topPlan?.resources.ndrfTeams ?? 1} NDRF squads, and ${topPlan?.resources.ambulances ?? 1} ambulances while gating dry vehicles away from submerged underpasses.`;
    } else {
      headline =
        verdictBadge === "REROUTE"
          ? `Deploy Boats / Airlift (${vehicleMeta.label} Blocked)`
          : `NDRF Strike Order: ${topPlan?.zoneName ?? scenario.region}`;
      answerText = `As ${personaMeta.label} (${vehicleMeta.label}): ${
        dischargeExceedsVehicle
          ? `Caution — discharge ${input.riverDischargeM3s.toFixed(1)} m3/s exceeds ${vehicleMeta.label} wading limit; transition to shallow-draft inflatable boats (${topPlan?.resources.rescueBoats ?? 2} boats staged) along ${topPlan?.zoneName ?? scenario.region}.`
          : `${topPlan?.zoneName ?? scenario.region} is prioritized (${topPlan?.priorityTier ?? "P1"}) via ${recommendedCorridor}. Assign ${topPlan?.resources.rescueBoats ?? 1} rescue boat(s) and ${topPlan?.resources.ndrfTeams ?? 1} NDRF squad(s).`
      }`;
    }
  }

  return {
    personaLabel: personaMeta.label,
    vehicleLabel: vehicleMeta.label,
    engineMode: "context-rule-engine",
    headline,
    verdictBadge,
    recommendedCorridor,
    sensorDirective,
    rationalePoints,
    answerText,
  };
}
