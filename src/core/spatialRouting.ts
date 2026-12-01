import { haversineMeters } from "./georef.js";
import type {
  Facility,
  FacilityType,
  GeoPoint,
  GeoreferencedDetection,
  PriorityDispatchPlan,
  ResourceAllocation,
  ResourcePoolSummary,
  RoadEdge,
  RoadGraph,
  RoadNode,
  RouteResult,
} from "./types.js";

/** Baseline regional emergency resource inventory available for mission assignment. */
export const DEFAULT_RESOURCE_POOL: ResourceAllocation = {
  rescueBoats: 6,
  ambulances: 8,
  ndrfTeams: 5,
  medicalKits: 36,
  uavRelayUnits: 3,
};

/** Summarize constrained fleet allocation against available regional pool capacity. */
export function summarizeResourcePool(
  plans: PriorityDispatchPlan[],
  available: ResourceAllocation = DEFAULT_RESOURCE_POOL
): ResourcePoolSummary {
  const dispatched: ResourceAllocation = {
    rescueBoats: 0,
    ambulances: 0,
    ndrfTeams: 0,
    medicalKits: 0,
    uavRelayUnits: 0,
  };
  for (const plan of plans) {
    dispatched.rescueBoats += plan.resources.rescueBoats;
    dispatched.ambulances += plan.resources.ambulances;
    dispatched.ndrfTeams += plan.resources.ndrfTeams;
    dispatched.medicalKits += plan.resources.medicalKits;
    dispatched.uavRelayUnits += plan.resources.uavRelayUnits;
  }
  return {
    available,
    dispatched,
    remaining: {
      rescueBoats: Math.max(0, available.rescueBoats - dispatched.rescueBoats),
      ambulances: Math.max(0, available.ambulances - dispatched.ambulances),
      ndrfTeams: Math.max(0, available.ndrfTeams - dispatched.ndrfTeams),
      medicalKits: Math.max(0, available.medicalKits - dispatched.medicalKits),
      uavRelayUnits: Math.max(0, available.uavRelayUnits - dispatched.uavRelayUnits),
    },
  };
}

interface PathSearchOutput {
  reachable: boolean;
  pathNodeIds: string[];
  usedEdgeIds: string[];
  distanceM: number;
}

function runShortestPath(
  graph: RoadGraph,
  startNodeId: string,
  goalNodeId: string,
  blockedEdgeSet: Set<string>
): PathSearchOutput {
  const nodeMap = new Map<string, RoadNode>(
    graph.nodes.map((node) => [node.id, node])
  );
  const startNode = nodeMap.get(startNodeId);
  const goalNode = nodeMap.get(goalNodeId);
  if (!startNode || !goalNode) {
    return { reachable: false, pathNodeIds: [], usedEdgeIds: [], distanceM: Infinity };
  }

  const adjacency = new Map<
    string,
    Array<{ neighborId: string; edge: RoadEdge; lengthM: number }>
  >();

  for (const edge of graph.edges) {
    if (blockedEdgeSet.has(edge.id)) continue;
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode || !toNode) continue;

    const lengthM = haversineMeters(fromNode.coord, toNode.coord);
    const forwardList = adjacency.get(edge.from) ?? [];
    forwardList.push({ neighborId: edge.to, edge, lengthM });
    adjacency.set(edge.from, forwardList);

    const reverseList = adjacency.get(edge.to) ?? [];
    reverseList.push({ neighborId: edge.from, edge, lengthM });
    adjacency.set(edge.to, reverseList);
  }

  const openSet = new Set<string>([startNodeId]);
  const cameFrom = new Map<string, { prevNodeId: string; edgeId: string }>();
  const gScore = new Map<string, number>([[startNodeId, 0]]);
  const fScore = new Map<string, number>([
    [startNodeId, haversineMeters(startNode.coord, goalNode.coord)],
  ]);

  while (openSet.size > 0) {
    let current = "";
    let bestF = Infinity;
    for (const candidate of openSet) {
      const score = fScore.get(candidate) ?? Infinity;
      if (score < bestF) {
        bestF = score;
        current = candidate;
      }
    }

    if (!current) break;
    if (current === goalNodeId) {
      const pathNodeIds: string[] = [current];
      const usedEdgeIds: string[] = [];
      let cursor = current;
      while (cameFrom.has(cursor)) {
        const step = cameFrom.get(cursor)!;
        usedEdgeIds.unshift(step.edgeId);
        pathNodeIds.unshift(step.prevNodeId);
        cursor = step.prevNodeId;
      }
      return {
        reachable: true,
        pathNodeIds,
        usedEdgeIds,
        distanceM: Number((gScore.get(goalNodeId) ?? 0).toFixed(1)),
      };
    }

    openSet.delete(current);
    const neighbors = adjacency.get(current) ?? [];
    for (const { neighborId, edge, lengthM } of neighbors) {
      const tentativeG = (gScore.get(current) ?? Infinity) + lengthM;
      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, { prevNodeId: current, edgeId: edge.id });
        gScore.set(neighborId, tentativeG);
        const neighborCoord = nodeMap.get(neighborId)!.coord;
        fScore.set(
          neighborId,
          tentativeG + haversineMeters(neighborCoord, goalNode.coord)
        );
        openSet.add(neighborId);
      }
    }
  }

  return { reachable: false, pathNodeIds: [], usedEdgeIds: [], distanceM: Infinity };
}

/**
 * Finds the nearest road node ID to a given ground coordinate.
 */
export function findNearestRoadNode(
  coord: GeoPoint,
  graph: RoadGraph
): RoadNode | null {
  let nearest: RoadNode | null = null;
  let bestDist = Infinity;

  for (const node of graph.nodes) {
    const dist = haversineMeters(coord, node.coord);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = node;
    }
  }
  return nearest;
}

/**
 * Computes an A* accessible route from an incident coordinate to the closest
 * matching critical facility while avoiding blocked/flooded road edges.
 */
export function findAccessibleFacilityRoute(
  incidentCoord: GeoPoint,
  graph: RoadGraph,
  facilities: Facility[],
  blockedEdgeIds: string[],
  preferredTypes: FacilityType[] = ["ndrf_base", "hospital", "shelter", "helipad"]
): RouteResult {
  const startNode = findNearestRoadNode(incidentCoord, graph);
  if (!startNode || facilities.length === 0) {
    return {
      reachable: false,
      targetFacility: null,
      pathNodeIds: [],
      pathCoords: [],
      distanceM: Infinity,
      estimatedEtaMin: Infinity,
      detourFactor: 1,
      usedEdgeIds: [],
      blockedEdgesAvoided: blockedEdgeIds,
      explanation: "No road graph nodes or emergency facilities available.",
    };
  }

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const blockedSet = new Set(blockedEdgeIds);
  const emptySet = new Set<string>();

  const candidateFacilities = facilities.filter((f) =>
    preferredTypes.includes(f.type)
  );
  const targets = candidateFacilities.length > 0 ? candidateFacilities : facilities;

  let bestResult: {
    facility: Facility;
    search: PathSearchOutput;
  } | null = null;
  let globalBaselineMinDist = Infinity;

  for (const facility of targets) {
    const baseline = runShortestPath(
      graph,
      facility.nodeId,
      startNode.id,
      emptySet
    );
    if (baseline.reachable && baseline.distanceM < globalBaselineMinDist) {
      globalBaselineMinDist = baseline.distanceM;
    }

    const accessible = runShortestPath(
      graph,
      facility.nodeId,
      startNode.id,
      blockedSet
    );
    if (!accessible.reachable) continue;

    if (!bestResult || accessible.distanceM < bestResult.search.distanceM) {
      bestResult = {
        facility,
        search: accessible,
      };
    }
  }

  if (!bestResult) {
    // Identify best facility via air distance for helicopter/boat dispatch
    const airSorted = [...targets].sort(
      (a, b) =>
        haversineMeters(a.coord, incidentCoord) -
        haversineMeters(b.coord, incidentCoord)
    );
    const fallbackFacility = airSorted[0];
    const airDist = Number(
      haversineMeters(fallbackFacility.coord, incidentCoord).toFixed(1)
    );

    return {
      reachable: false,
      targetFacility: fallbackFacility,
      pathNodeIds: [],
      pathCoords: [fallbackFacility.coord, incidentCoord],
      distanceM: airDist,
      estimatedEtaMin: Number((airDist / 220).toFixed(1)),
      detourFactor: 99,
      usedEdgeIds: [],
      blockedEdgesAvoided: blockedEdgeIds,
      explanation: `All road corridors to ${fallbackFacility.name} are cut off by floodwater (${blockedEdgeIds.length} blocked segments). Airlift / rescue boat insertion required (${airDist} m direct vector).`,
    };
  }

  const { facility, search } = bestResult;
  const baselineDist = Number.isFinite(globalBaselineMinDist)
    ? globalBaselineMinDist
    : search.distanceM;
  const detourFactor =
    baselineDist > 0
      ? Number((search.distanceM / baselineDist).toFixed(2))
      : 1;
  const speedMetersPerMin = 420; // ~25 km/h disaster corridor speed
  const estimatedEtaMin = Math.max(
    2,
    Number((search.distanceM / speedMetersPerMin).toFixed(1))
  );

  const pathCoords = search.pathNodeIds
    .map((id) => nodeMap.get(id)?.coord)
    .filter((c): c is GeoPoint => Boolean(c));

  const edgeLookup = new Map(graph.edges.map((e) => [e.id, e.name]));
  const roadSequence = search.usedEdgeIds
    .map((id) => edgeLookup.get(id) ?? id)
    .join(" -> ");

  const detourNote =
    detourFactor > 1.08
      ? ` Rerouted around ${blockedEdgeIds.length} flooded road segment(s) (${detourFactor}x normal path).`
      : " Direct primary road corridor open.";

  return {
    reachable: true,
    targetFacility: facility,
    pathNodeIds: search.pathNodeIds,
    pathCoords,
    distanceM: search.distanceM,
    estimatedEtaMin,
    detourFactor,
    usedEdgeIds: search.usedEdgeIds,
    blockedEdgesAvoided: blockedEdgeIds,
    explanation: `Dispatch from ${facility.name} via ${roadSequence || startNode.name} (${search.distanceM} m, ~${estimatedEtaMin} min).${detourNote}`,
  };
}

function severityWeight(severity: GeoreferencedDetection["severity"]): number {
  switch (severity) {
    case "catastrophic":
      return 35;
    case "major":
      return 22;
    case "minor":
      return 10;
    default:
      return 2;
  }
}

/**
 * Spatial clustering and prioritization agent logic: groups nearby detections
 * (<= 220 m radius), fuses road accessibility, computes priority scores,
 * and emits explainable resource allocations.
 */
export function computePriorityDispatchPlans(
  detections: GeoreferencedDetection[],
  graph: RoadGraph,
  facilities: Facility[],
  blockedEdgeIds: string[]
): PriorityDispatchPlan[] {
  if (detections.length === 0) return [];

  const clusters: GeoreferencedDetection[][] = [];
  const assigned = new Set<string>();

  for (const det of detections) {
    if (assigned.has(det.id)) continue;
    const cluster: GeoreferencedDetection[] = [det];
    assigned.add(det.id);

    for (const other of detections) {
      if (assigned.has(other.id)) continue;
      if (haversineMeters(det.groundCoord, other.groundCoord) <= 220) {
        cluster.push(other);
        assigned.add(other.id);
      }
    }
    clusters.push(cluster);
  }

  const rawPlans = clusters.map((cluster, idx) => {
    const avgLat =
      cluster.reduce((s, d) => s + d.groundCoord.lat, 0) / cluster.length;
    const avgLon =
      cluster.reduce((s, d) => s + d.groundCoord.lon, 0) / cluster.length;
    const centroid: GeoPoint = {
      lat: Number(avgLat.toFixed(7)),
      lon: Number(avgLon.toFixed(7)),
    };

    const people = cluster.filter((d) => d.objectClass === "person");
    const vehicles = cluster.filter((d) => d.objectClass === "vehicle");
    const buildings = cluster.filter(
      (d) => d.objectClass === "building" && d.severity !== "intact"
    );
    const blocked = cluster.filter(
      (d) =>
        (d.objectClass === "road_segment" || d.objectClass === "bridge") &&
        (d.severity === "catastrophic" || d.severity === "major")
    );

    const route = findAccessibleFacilityRoute(
      centroid,
      graph,
      facilities,
      blockedEdgeIds
    );

    const baseSeverity = cluster.reduce(
      (maxW, d) => Math.max(maxW, severityWeight(d.severity)),
      0
    );
    const isolationBonus = !route.reachable
      ? 28
      : route.detourFactor > 1.25
        ? 14
        : 0;

    const rawScore = Math.min(
      100,
      Math.round(
        people.length * 18 +
          vehicles.length * 8 +
          buildings.length * 10 +
          baseSeverity +
          isolationBonus
      )
    );

    const priorityTier: PriorityDispatchPlan["priorityTier"] =
      rawScore >= 70
        ? "P1-CRITICAL"
        : rawScore >= 42
          ? "P2-URGENT"
          : "P3-MONITOR";

    const nearestNode = findNearestRoadNode(centroid, graph);
    const hasWaterHazard = cluster.some(
      (d) => d.objectClass === "flood_zone" || d.source === "sar_radar"
    );

    const resources: ResourceAllocation = {
      rescueBoats:
        !route.reachable || hasWaterHazard || people.length > 0
          ? Math.max(1, Math.ceil((people.length + 1) / 2))
          : 0,
      ambulances: people.length > 0 || vehicles.length > 0 ? 1 : 0,
      ndrfTeams: priorityTier === "P1-CRITICAL" ? 2 : 1,
      medicalKits: Math.max(2, people.length * 2),
      uavRelayUnits: !route.reachable ? 1 : 0,
    };

    const rationale = [
      `Detected ${people.length} stranded person(s), ${vehicles.length} vehicle(s), and ${buildings.length} damaged structure(s) around ${nearestNode?.name ?? `Sector ${idx + 1}`}.`,
      route.explanation,
      `Priority Score ${rawScore}/100 (${priorityTier}) driven by human exposure + severity (${baseSeverity}) + access penalty (${isolationBonus}).`,
    ].join(" ");

    const sectorTitle = nearestNode
      ? nearestNode.name.endsWith("Sector")
        ? nearestNode.name
        : `${nearestNode.name} Sector`
      : `Impact Sector ${idx + 1}`;

    return {
      zoneId: `zone-${idx + 1}`,
      zoneName: sectorTitle,
      priorityRank: idx + 1,
      priorityTier,
      priorityScore: rawScore,
      centroid,
      affectedPeopleCount: people.length,
      damagedStructuresCount: buildings.length,
      blockedRoadsCount: blocked.length,
      nearestFacilityRoute: route,
      resources,
      rationale,
      evidenceIds: cluster.map((d) => d.id),
    };
  });

  rawPlans.sort((a, b) => b.priorityScore - a.priorityScore);
  return rawPlans.map((plan, index) => ({
    ...plan,
    priorityRank: index + 1,
  }));
}
