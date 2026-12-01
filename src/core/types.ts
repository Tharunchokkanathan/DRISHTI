export type ObjectClass =
  | "person"
  | "vehicle"
  | "building"
  | "road_segment"
  | "flood_zone"
  | "bridge";

export type DamageSeverity = "catastrophic" | "major" | "minor" | "intact";

export type SensorSource =
  | "uav_rgb"
  | "optical_eo"
  | "sar_radar"
  | "hyperspectral";

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface UavTelemetry {
  timestampIso: string;
  gnss: {
    lat: number;
    lon: number;
    altitudeAGL_m: number;
    horizontalAccuracyM?: number;
  };
  orientation: {
    /** Compass heading clockwise from true North (0 = N, 90 = E, 180 = S, 270 = W). */
    yawDeg: number;
    /** Camera tilt from horizontal (-90 = straight down nadir, -45 = oblique forward). */
    pitchDeg: number;
    /** Lateral bank angle around optical axis in degrees. */
    rollDeg: number;
  };
  intrinsics: {
    focalLengthMm: number;
    sensorWidthMm: number;
    sensorHeightMm: number;
    imageWidthPx: number;
    imageHeightPx: number;
    radialDistortionK1?: number;
  };
}

/** Normalized bounding box [ymin, xmin, ymax, xmax] on 0..1000 image scale. */
export type NormalizedBBox = [number, number, number, number];

export interface RawDetection {
  id: string;
  objectClass: ObjectClass;
  label: string;
  confidence: number;
  bboxNorm: NormalizedBBox;
  severity: DamageSeverity;
  source: SensorSource;
  notes?: string;
}

export interface GeoreferencedDetection extends RawDetection {
  pixelCenter: {
    uPx: number;
    vPx: number;
  };
  groundCoord: GeoPoint;
  slantRangeM: number;
  groundFootprintM2: number;
  positionalUncertaintyM: number;
  timestampIso: string;
}

export interface GroundControlPoint {
  id: string;
  label: string;
  uPx: number;
  vPx: number;
  trueCoord: GeoPoint;
}

export interface PointErrorSample {
  id: string;
  label: string;
  estimated: GeoPoint;
  actual: GeoPoint;
  errorM: number;
}

export interface GeorefAccuracyReport {
  targetThresholdM: number;
  sampleCount: number;
  meanPositionalErrorM: number;
  rmseM: number;
  maxErrorM: number;
  p95ErrorM: number;
  passesTarget: boolean;
  samples: PointErrorSample[];
}

export type FacilityType = "hospital" | "ndrf_base" | "shelter" | "helipad";

export interface Facility {
  id: string;
  name: string;
  type: FacilityType;
  nodeId: string;
  coord: GeoPoint;
  capacityLabel: string;
}

export interface RoadNode {
  id: string;
  name: string;
  coord: GeoPoint;
}

export interface RoadEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  isBridgeOrUnderpass?: boolean;
  initiallyBlocked?: boolean;
}

export interface RoadGraph {
  nodes: RoadNode[];
  edges: RoadEdge[];
}

export interface RouteResult {
  reachable: boolean;
  targetFacility: Facility | null;
  pathNodeIds: string[];
  pathCoords: GeoPoint[];
  distanceM: number;
  estimatedEtaMin: number;
  detourFactor: number;
  usedEdgeIds: string[];
  blockedEdgesAvoided: string[];
  explanation: string;
}

export interface ResourceAllocation {
  rescueBoats: number;
  ambulances: number;
  ndrfTeams: number;
  medicalKits: number;
  uavRelayUnits: number;
}

export interface PriorityDispatchPlan {
  zoneId: string;
  zoneName: string;
  priorityRank: number;
  priorityTier: "P1-CRITICAL" | "P2-URGENT" | "P3-MONITOR";
  priorityScore: number;
  centroid: GeoPoint;
  affectedPeopleCount: number;
  damagedStructuresCount: number;
  blockedRoadsCount: number;
  nearestFacilityRoute: RouteResult;
  resources: ResourceAllocation;
  rationale: string;
  evidenceIds: string[];
}

export interface AgentTraceStep {
  agentId:
    | "perception"
    | "georeferencing"
    | "damage_analyst"
    | "spatial_reasoner"
    | "response_commander";
  agentName: string;
  role: string;
  mode: "gemini-4-hydrogen" | "deterministic-tool" | "hybrid";
  durationMs: number;
  summary: string;
  toolCalls: string[];
  structuredOutput: Record<string, unknown>;
}

export interface EdgePipelineMetrics {
  hardwareProfile: string;
  quantization: string;
  fps: number;
  latencyMsPerFrame: number;
  framesAnalyzed: number;
  keyframesEscalated: number;
  bandwidthSavedPct: number;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  region: string;
  disasterType: "Urban Flood" | "Coastal Cyclone & Surge" | "Flash Flood" | "Earthquake";
  summary: string;
  populationExposed: number;
  sarInundationPct: number;
  hyperspectralAlert: string;
  telemetry: UavTelemetry;
  detections: RawDetection[];
  groundControlPoints: GroundControlPoint[];
  roadGraph: RoadGraph;
  facilities: Facility[];
}

export interface ResourcePoolSummary {
  available: ResourceAllocation;
  dispatched: ResourceAllocation;
  remaining: ResourceAllocation;
}

export interface MissionAnalysisResponse {
  missionId: string;
  scenarioId: string;
  timestampIso: string;
  aiEngine: "gemini-4-hydrogen" | "gemini-3.5-flash-lite" | "deterministic-fallback";
  engineDetail?: string;
  telemetry: UavTelemetry;
  detections: GeoreferencedDetection[];
  accuracyReport: GeorefAccuracyReport;
  dispatchPlans: PriorityDispatchPlan[];
  resourcePool: ResourcePoolSummary;
  agentTrace: AgentTraceStep[];
  edgeMetrics: EdgePipelineMetrics;
  blockedEdgeIds: string[];
}

export type ResponderPersona =
  | "ndrf_rescue"
  | "ambulance_medical"
  | "gis_analyst"
  | "incident_commander";

export type VehicleClearance = "rescue_boat" | "ambulance_4x4" | "heavy_truck_10t";

export interface AssistantContextInput {
  scenarioId: string;
  persona: ResponderPersona;
  vehicleClearance: VehicleClearance;
  question: string;
  riverDischargeM3s: number;
  cloudCoverPct: number;
  blockedEdgeIds: string[];
  telemetry?: UavTelemetry;
  detections?: GeoreferencedDetection[];
  accuracyReport?: GeorefAccuracyReport;
  dispatchPlans?: PriorityDispatchPlan[];
}

export interface AssistantRecommendation {
  personaLabel: string;
  vehicleLabel: string;
  engineMode: "gemini-4-hydrogen" | "gemini-3.5-flash-lite" | "context-rule-engine";
  headline: string;
  verdictBadge: "GO" | "CAUTION" | "REROUTE";
  recommendedCorridor: string;
  sensorDirective: string;
  rationalePoints: string[];
  answerText: string;
}
