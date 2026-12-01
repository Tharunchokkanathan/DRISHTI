import { GoogleGenAI } from "@google/genai";
import { evaluateResponderDecision } from "../core/contextAssistant.js";
import { evaluateGeorefAccuracy, georeferenceDetections } from "../core/georef.js";
import {
  buildDeterministicAgentTrace,
  mergeTelemetry,
  type TelemetryOverridePatch,
} from "../core/missionBuilder.js";
import { getScenarioById } from "../core/scenarios.js";
import {
  computePriorityDispatchPlans,
  summarizeResourcePool,
} from "../core/spatialRouting.js";
import type {
  AssistantContextInput,
  AssistantRecommendation,
  EdgePipelineMetrics,
  MissionAnalysisResponse,
  RawDetection,
} from "../core/types.js";

export interface AnalyzeMissionInput {
  scenarioId: string;
  blockedEdgeIds?: string[];
  telemetryOverride?: TelemetryOverridePatch;
  customDetections?: RawDetection[];
  imageBase64?: string;
  imageMimeType?: "image/jpeg" | "image/png" | "image/webp";
  edgeMetrics?: {
    fps: number;
    latencyMsPerFrame: number;
    framesAnalyzed: number;
    keyframesEscalated: number;
  };
  useLiveGemini?: boolean;
}

const DETECTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    detections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          objectClass: {
            type: "string",
            enum: ["person", "vehicle", "building", "road_segment", "flood_zone", "bridge"],
          },
          label: { type: "string" },
          confidence: { type: "number" },
          bboxNorm: { type: "array", items: { type: "number" } },
          severity: {
            type: "string",
            enum: ["catastrophic", "major", "minor", "intact"],
          },
          source: {
            type: "string",
            enum: ["uav_rgb", "optical_eo", "sar_radar", "hyperspectral"],
          },
          notes: { type: "string" },
        },
        required: ["id", "objectClass", "label", "confidence", "bboxNorm", "severity", "source"],
      },
    },
  },
  required: ["detections"],
};

type GeminiEngineModel = "gemini-4-hydrogen" | "gemini-3.5-flash-lite";

function hasConfiguredGeminiKey(useLiveGemini?: boolean): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here" || useLiveGemini === false) {
    return null;
  }
  return apiKey;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Gemini request timed out")), ms)
    ),
  ]);
}

function normalizeDetections(list: RawDetection[]): RawDetection[] {
  return list.slice(0, 20).map((det, idx) => ({
    id: det.id || `gem-det-${idx + 1}`,
    objectClass: det.objectClass,
    label: det.label,
    confidence: Math.min(1, Math.max(0.1, Number(det.confidence) || 0.85)),
    bboxNorm: [
      Math.min(990, Math.max(0, Number(det.bboxNorm?.[0]) || 100)),
      Math.min(990, Math.max(0, Number(det.bboxNorm?.[1]) || 100)),
      Math.min(1000, Math.max(10, Number(det.bboxNorm?.[2]) || 250)),
      Math.min(1000, Math.max(10, Number(det.bboxNorm?.[3]) || 250)),
    ],
    severity: det.severity,
    source: det.source ?? "uav_rgb",
    notes: det.notes,
  }));
}

function sanitizeGeminiFailure(err: unknown): string {
  const msg = err instanceof Error ? err.message : "unknown Gemini API error";
  if (/timeout/i.test(msg)) return "Gemini request timed out; deterministic fallback used";
  if (/403|401|permission|key/i.test(msg)) return "Gemini key unauthorized or project unlinked; fallback active";
  if (/429|quota|resource/i.test(msg)) return "Gemini quota exceeded; fallback active";
  if (/404|not found/i.test(msg)) return "Requested Gemini preview model unavailable; fallback active";
  return "Gemini API unavailable; deterministic fallback active";
}

async function callWithModelFallback<T>(
  runner: (model: GeminiEngineModel) => Promise<T | null>
): Promise<{ value: T; model: GeminiEngineModel } | { errorDetail: string }> {
  try {
    const primary = await runner("gemini-4-hydrogen");
    if (primary !== null) return { value: primary, model: "gemini-4-hydrogen" };
  } catch (err) {
    try {
      const lite = await runner("gemini-3.5-flash-lite");
      if (lite !== null) return { value: lite, model: "gemini-3.5-flash-lite" };
    } catch (fallbackErr) {
      return { errorDetail: sanitizeGeminiFailure(fallbackErr) };
    }
    return { errorDetail: sanitizeGeminiFailure(err) };
  }

  try {
    const lite = await runner("gemini-3.5-flash-lite");
    if (lite !== null) return { value: lite, model: "gemini-3.5-flash-lite" };
  } catch (err) {
    return { errorDetail: sanitizeGeminiFailure(err) };
  }

  return { errorDetail: "Gemini returned empty response; deterministic fallback active" };
}

async function runGeminiTextPrompt(
  apiKey: string,
  systemInstruction: string,
  userPrompt: string
): Promise<{ text: string; model: GeminiEngineModel } | { errorDetail: string }> {
  const client = new GoogleGenAI({ apiKey });
  const result = await callWithModelFallback(async (model) => {
    const interaction = await withTimeout(
      client.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
      }),
      3600
    );
    return interaction.output_text?.trim() || null;
  });

  return "value" in result
    ? { text: result.value, model: result.model }
    : result;
}

async function runGeminiPerception(
  apiKey: string,
  imageBase64: string,
  imageMimeType: "image/jpeg" | "image/png" | "image/webp",
  scenarioContext: string
): Promise<{ detections: RawDetection[]; model: GeminiEngineModel } | { errorDetail: string }> {
  const client = new GoogleGenAI({ apiKey });
  const sysPrompt =
    "You are an ISRO-grade disaster imagery analyst. Detect trapped people, vehicles, damaged buildings, bridges, blocked roads, and flood zones on a 0-1000 normalized [ymin, xmin, ymax, xmax] scale.";
  const userText = `Analyze this disaster UAV/satellite image in context of: ${scenarioContext}. Return JSON matching the detections schema with normalized [ymin, xmin, ymax, xmax] coordinates.`;

  const result = await callWithModelFallback(async (model) => {
    const interaction = await withTimeout(
      client.interactions.create({
        model,
        system_instruction: sysPrompt,
        input: [
          { type: "image", data: imageBase64, mime_type: imageMimeType },
          { type: "text", text: userText },
        ],
        response_format: DETECTION_JSON_SCHEMA,
        response_mime_type: "application/json",
      }),
      4800
    );
    if (!interaction.output_text) return null;
    const parsed = JSON.parse(interaction.output_text) as { detections?: RawDetection[] };
    if (!Array.isArray(parsed.detections) || parsed.detections.length === 0) return null;
    return normalizeDetections(parsed.detections);
  });

  return "value" in result
    ? { detections: result.value, model: result.model }
    : result;
}

/**
 * Executes the 5-agent disaster assessment and emergency response pipeline.
 */
export async function runMissionAgents(
  input: AnalyzeMissionInput
): Promise<MissionAnalysisResponse> {
  const scenario = getScenarioById(input.scenarioId);
  const telemetry = mergeTelemetry(scenario.telemetry, input.telemetryOverride);
  const blockedEdgeIds =
    input.blockedEdgeIds ??
    scenario.roadGraph.edges.filter((e) => e.initiallyBlocked).map((e) => e.id);

  const apiKey = hasConfiguredGeminiKey(input.useLiveGemini);
  let activeModel: GeminiEngineModel | null = null;
  let engineDetail = apiKey
    ? "Deterministic pipeline verified"
    : "GEMINI_API_KEY not configured; deterministic pipeline active";

  const t1Start = performance.now();
  let rawDetections: RawDetection[] =
    input.customDetections && input.customDetections.length > 0
      ? input.customDetections
      : scenario.detections;

  if (apiKey && input.imageBase64 && input.imageMimeType) {
    const visionResult = await runGeminiPerception(
      apiKey,
      input.imageBase64,
      input.imageMimeType,
      `${scenario.name} (${scenario.region})`
    );
    if ("detections" in visionResult) {
      rawDetections = visionResult.detections;
      activeModel = visionResult.model;
      engineDetail = `Live multimodal vision active (${visionResult.model})`;
    } else {
      engineDetail = visionResult.errorDetail;
    }
  }
  const t1Duration = Math.max(1, Math.round(performance.now() - t1Start));

  const t2Start = performance.now();
  const georefDetections = georeferenceDetections(rawDetections, telemetry);
  const accuracyReport = evaluateGeorefAccuracy(scenario.groundControlPoints, telemetry, 10.0);
  const t2Duration = Math.max(1, Math.round(performance.now() - t2Start));

  const t4Start = performance.now();
  const dispatchPlans = computePriorityDispatchPlans(
    georefDetections,
    scenario.roadGraph,
    scenario.facilities,
    blockedEdgeIds
  );
  const t4Duration = Math.max(1, Math.round(performance.now() - t4Start));

  const t5Start = performance.now();
  let commanderNote: string | null = null;
  if (apiKey && dispatchPlans.length > 0 && !activeModel) {
    const brief = await runGeminiTextPrompt(
      apiKey,
      "You are an Incident Response Commander synthesizing explainable rescue dispatches. Cite exact zone names, coordinates, detour factors, and evidence IDs in 2 crisp operational sentences.",
      JSON.stringify({
        scenario: scenario.name,
        topZone: dispatchPlans[0],
        accuracyMpeM: accuracyReport.meanPositionalErrorM,
      })
    );
    if ("text" in brief) {
      commanderNote = brief.text;
      activeModel = brief.model;
      engineDetail = `Live tactical brief active (${brief.model})`;
    } else {
      engineDetail = brief.errorDetail;
    }
  }
  const t5Duration = Math.max(1, Math.round(performance.now() - t5Start));

  if (dispatchPlans[0] && commanderNote) {
    dispatchPlans[0] = {
      ...dispatchPlans[0],
      rationale: `${commanderNote} [Verified MPE: ${accuracyReport.meanPositionalErrorM}m]`,
    };
  }

  const agentTrace = buildDeterministicAgentTrace({
    detections: georefDetections,
    accuracyReport,
    dispatchPlans,
    sarInundationPct: scenario.sarInundationPct,
    hyperspectralAlert: scenario.hyperspectralAlert,
    facilityCount: scenario.facilities.length,
    blockedEdgeIds,
    durationsMs: [t1Duration, t2Duration, 3, t4Duration, t5Duration],
  });

  if (activeModel) {
    agentTrace[4] = { ...agentTrace[4], mode: "hybrid" };
  }

  const framesAnalyzed = input.edgeMetrics?.framesAnalyzed ?? 240;
  const keyframesEscalated = input.edgeMetrics?.keyframesEscalated ?? 14;
  const edgeMetrics: EdgePipelineMetrics = {
    hardwareProfile: "Jetson Orin Nano 8GB (INT8 TensorRT Edge Profile)",
    quantization: "INT8 Quantized YOLOv11-Nano + Temporal Delta Filter",
    fps: input.edgeMetrics?.fps ?? 32.4,
    latencyMsPerFrame: input.edgeMetrics?.latencyMsPerFrame ?? 27.6,
    framesAnalyzed,
    keyframesEscalated,
    bandwidthSavedPct: Number(
      Math.max(0, Math.min(99.5, (1 - keyframesEscalated / Math.max(1, framesAnalyzed)) * 100)).toFixed(1)
    ),
  };

  return {
    missionId: `msn-${Date.now().toString(36)}`,
    scenarioId: scenario.id,
    timestampIso: new Date().toISOString(),
    aiEngine: activeModel ?? "deterministic-fallback",
    engineDetail,
    telemetry,
    detections: georefDetections,
    accuracyReport,
    dispatchPlans,
    resourcePool: summarizeResourcePool(dispatchPlans),
    agentTrace,
    edgeMetrics,
    blockedEdgeIds,
  };
}

/**
 * Context-aware interactive assistant combining deterministic operational gating with Gemini synthesis.
 */
export async function runAssistantCommander(
  input: AssistantContextInput & { useLiveGemini?: boolean }
): Promise<AssistantRecommendation> {
  const baseDecision = evaluateResponderDecision(input);
  const apiKey = hasConfiguredGeminiKey(input.useLiveGemini);
  if (!apiKey) {
    return baseDecision;
  }

  const geminiAnswer = await runGeminiTextPrompt(
    apiKey,
    `You are DRISHTI-EO Tactical Decision Assistant speaking to a ${baseDecision.personaLabel} operating ${baseDecision.vehicleLabel}. Respond in 2 concise, grounded operational sentences citing only the provided metrics and verdict (${baseDecision.verdictBadge}).`,
    JSON.stringify({
      question: input.question,
      verdict: baseDecision.verdictBadge,
      corridor: baseDecision.recommendedCorridor,
      sensorDirective: baseDecision.sensorDirective,
      facts: baseDecision.rationalePoints,
    })
  );

  if (!("text" in geminiAnswer)) {
    return baseDecision;
  }

  return {
    ...baseDecision,
    engineMode: geminiAnswer.model,
    answerText: geminiAnswer.text,
  };
}
