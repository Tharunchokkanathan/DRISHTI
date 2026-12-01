import { useEffect, useRef } from "react";
import L from "leaflet";
import { CHENNAI_VECTOR_LAYERS } from "../../core/chennaiVector.js";
import type {
  Facility,
  GeoreferencedDetection,
  PriorityDispatchPlan,
  RoadGraph,
  UavTelemetry,
} from "../../core/types.js";

interface MissionMapProps {
  scenarioId: string;
  telemetry: UavTelemetry;
  detections: GeoreferencedDetection[];
  roadGraph: RoadGraph;
  facilities: Facility[];
  blockedEdgeIds: string[];
  dispatchPlans: PriorityDispatchPlan[];
  selectedDetectionId: string | null;
  dropMode: boolean;
  onSelectDetection: (id: string) => void;
  onToggleRoadBlocked: (edgeId: string) => void;
  onInjectSosAtCoord: (lat: number, lon: number) => void;
  theme: "light" | "dark";
}

function severityColor(severity: GeoreferencedDetection["severity"]): string {
  switch (severity) {
    case "catastrophic":
      return "#C81E1E";
    case "major":
      return "#B45309";
    case "minor":
      return "#0D7366";
    default:
      return "#47525E";
  }
}

function buildPopupElement(title: string, lines: string[]): HTMLElement {
  const wrap = document.createElement("div");
  wrap.style.fontFamily = "IBM Plex Sans, sans-serif";
  wrap.style.fontSize = "12px";
  wrap.style.lineHeight = "1.4";

  const heading = document.createElement("strong");
  heading.textContent = title;
  wrap.appendChild(heading);

  for (const line of lines) {
    const p = document.createElement("div");
    p.textContent = line;
    p.style.marginTop = "2px";
    wrap.appendChild(p);
  }
  return wrap;
}

export function MissionMap({
  scenarioId,
  telemetry,
  detections,
  roadGraph,
  facilities,
  blockedEdgeIds,
  dispatchPlans,
  selectedDetectionId,
  dropMode,
  onSelectDetection,
  onToggleRoadBlocked,
  onInjectSosAtCoord,
  theme,
}: MissionMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const lastFittedScenarioRef = useRef<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [13.0124, 80.2412],
      zoom: 15,
      zoomControl: true,
    });

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    // Subtle tactical canvas grid underneath external OSM tiles in case offline/blocked
    const GridBase = L.GridLayer.extend({
      createTile: function (coords: L.Coords) {
        const tile = document.createElement("canvas");
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const ctx = tile.getContext("2d");
        if (ctx) {
          ctx.fillStyle = theme === "dark" ? "#0F1920" : "#E8EEF2";
          ctx.fillRect(0, 0, size.x, size.y);
          ctx.strokeStyle =
            theme === "dark"
              ? "rgba(237, 242, 247, 0.08)"
              : "rgba(19, 28, 36, 0.08)";
          ctx.lineWidth = 1;
          ctx.strokeRect(0, 0, size.x, size.y);
          ctx.beginPath();
          ctx.moveTo(size.x / 2, 0);
          ctx.lineTo(size.x / 2, size.y);
          ctx.moveTo(0, size.y / 2);
          ctx.lineTo(size.x, size.y / 2);
          ctx.stroke();
          ctx.fillStyle =
            theme === "dark"
              ? "rgba(159, 176, 191, 0.35)"
              : "rgba(67, 83, 98, 0.4)";
          ctx.font = "10px monospace";
          ctx.fillText(`${coords.z}/${coords.x}/${coords.y}`, 8, 16);
        }
        return tile;
      },
    });
    const gridLayer = new (GridBase as unknown as new () => L.GridLayer)();
    gridLayer.addTo(map);

    const tile = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
      className: theme === "dark" ? "leaflet-dark-tiles" : "",
    });
    tile.addTo(map);
    tileLayerRef.current = tile;

    return () => {
      map.removeLayer(gridLayer);
    };
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (ev: L.LeafletMouseEvent) => {
      if (!dropMode) return;
      onInjectSosAtCoord(
        Number(ev.latlng.lat.toFixed(6)),
        Number(ev.latlng.lng.toFixed(6))
      );
    };

    map.on("click", handleClick);
    const el = containerRef.current;
    if (el) {
      el.style.cursor = dropMode ? "crosshair" : "";
    }
    return () => {
      map.off("click", handleClick);
    };
  }, [dropMode, onInjectSosAtCoord]);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const nodeLookup = new Map(roadGraph.nodes.map((n) => [n.id, n]));
    const blockedSet = new Set(blockedEdgeIds);

    // 0. Offline-safe Chennai hydrological & coastal vector reference layers
    L.polyline(
      CHENNAI_VECTOR_LAYERS.coastline.map((p): [number, number] => [p.lat, p.lon]),
      { color: "#0284C7", weight: 2.5, opacity: 0.45, dashArray: "8 6" }
    )
      .bindTooltip("Bay of Bengal Shoreline (Vector Fallback)")
      .addTo(layerGroup);

    L.polyline(
      CHENNAI_VECTOR_LAYERS.adyarRiver.map((p): [number, number] => [p.lat, p.lon]),
      { color: "#0D7366", weight: 4, opacity: 0.32 }
    )
      .bindTooltip("Adyar River Basin")
      .addTo(layerGroup);

    L.polyline(
      CHENNAI_VECTOR_LAYERS.ennoreCreek.map((p): [number, number] => [p.lat, p.lon]),
      { color: "#0D7366", weight: 4, opacity: 0.32 }
    )
      .bindTooltip("Ennore Creek")
      .addTo(layerGroup);

    L.polygon(
      CHENNAI_VECTOR_LAYERS.pallikaranaiMarsh.map((p): [number, number] => [p.lat, p.lon]),
      { color: "#0D7366", weight: 1.5, opacity: 0.35, fillOpacity: 0.08 }
    )
      .bindTooltip("Pallikaranai Wetland Basin")
      .addTo(layerGroup);

    // 1. Road Graph Edges (clickable to toggle flooded state)
    for (const edge of roadGraph.edges) {
      const from = nodeLookup.get(edge.from);
      const to = nodeLookup.get(edge.to);
      if (!from || !to) continue;
      const isBlocked = blockedSet.has(edge.id);

      const line = L.polyline(
        [
          [from.coord.lat, from.coord.lon],
          [to.coord.lat, to.coord.lon],
        ],
        {
          color: isBlocked ? "#C81E1E" : "#64748B",
          weight: isBlocked ? 5 : 3,
          opacity: isBlocked ? 0.9 : 0.55,
          dashArray: isBlocked ? "6 6" : undefined,
        }
      );

      line.bindTooltip(
        `${edge.name} (${isBlocked ? "BLOCKED · Click to clear" : "OPEN · Click to mark flooded"})`
      );
      line.on("click", () => onToggleRoadBlocked(edge.id));
      line.addTo(layerGroup);
    }

    // 2. Accessible Rescue Routes from A* Spatial Agent
    for (const plan of dispatchPlans) {
      const route = plan.nearestFacilityRoute;
      if (route.pathCoords.length < 2) continue;

      const routeLine = L.polyline(
        route.pathCoords.map((c): [number, number] => [c.lat, c.lon]),
        {
          color: route.reachable ? "#0D7366" : "#B45309",
          weight: 5,
          opacity: 0.92,
          dashArray: route.reachable ? undefined : "4 8",
        }
      );
      routeLine.bindPopup(
        buildPopupElement(`${plan.zoneName} · Rescue Corridor`, [
          route.reachable
            ? `Accessible route: ${route.distanceM} m (~${route.estimatedEtaMin} min)`
            : `Road blocked — Direct boat/airlift vector: ${route.distanceM} m`,
          `Detour factor: ${route.detourFactor}x`,
        ])
      );
      routeLine.addTo(layerGroup);
    }

    // 3. Critical Facilities
    for (const fac of facilities) {
      const marker = L.circleMarker([fac.coord.lat, fac.coord.lon], {
        radius: 8,
        color: "#FFFFFF",
        weight: 2,
        fillColor: "#0D7366",
        fillOpacity: 0.95,
      });
      marker.bindPopup(
        buildPopupElement(fac.name, [
          `Type: ${fac.type.replace("_", " ").toUpperCase()}`,
          `Capacity: ${fac.capacityLabel}`,
          `${fac.coord.lat.toFixed(5)}, ${fac.coord.lon.toFixed(5)}`,
        ])
      );
      marker.addTo(layerGroup);
    }

    // 4. UAV GNSS Position & Sightline Vector to selected detection
    const uavMarker = L.circleMarker(
      [telemetry.gnss.lat, telemetry.gnss.lon],
      {
        radius: 7,
        color: "#181E24",
        weight: 2,
        fillColor: "#F59E0B",
        fillOpacity: 1,
      }
    );
    uavMarker.bindPopup(
      buildPopupElement("UAV Platform (GNSS)", [
        `Alt: ${telemetry.gnss.altitudeAGL_m} m AGL`,
        `Yaw: ${telemetry.orientation.yawDeg} deg | Pitch: ${telemetry.orientation.pitchDeg} deg`,
        `${telemetry.gnss.lat.toFixed(5)}, ${telemetry.gnss.lon.toFixed(5)}`,
      ])
    );
    uavMarker.addTo(layerGroup);

    // 5. Georeferenced Detections + Uncertainty Circles
    for (const det of detections) {
      const isSelected = det.id === selectedDetectionId;
      const color = severityColor(det.severity);

      if (isSelected) {
        L.polyline(
          [
            [telemetry.gnss.lat, telemetry.gnss.lon],
            [det.groundCoord.lat, det.groundCoord.lon],
          ],
          {
            color: "#F59E0B",
            weight: 2,
            dashArray: "3 5",
          }
        ).addTo(layerGroup);
      }

      L.circle([det.groundCoord.lat, det.groundCoord.lon], {
        radius: Math.max(4, det.positionalUncertaintyM),
        color,
        weight: isSelected ? 2 : 1,
        fillOpacity: 0.14,
      }).addTo(layerGroup);

      const pin = L.circleMarker([det.groundCoord.lat, det.groundCoord.lon], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? "#FFFFFF" : color,
        weight: isSelected ? 3 : 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });

      pin.bindPopup(
        buildPopupElement(`${det.label} (${det.objectClass})`, [
          `WGS84: ${det.groundCoord.lat.toFixed(6)}, ${det.groundCoord.lon.toFixed(6)}`,
          `Severity: ${det.severity.toUpperCase()} · Conf: ${Math.round(det.confidence * 100)}%`,
          `Uncertainty: +/-${det.positionalUncertaintyM} m · Footprint: ${det.groundFootprintM2} m2`,
          `Source: ${det.source}`,
        ])
      );
      pin.on("click", () => onSelectDetection(det.id));
      pin.addTo(layerGroup);
    }

  }, [
    telemetry,
    detections,
    roadGraph,
    facilities,
    blockedEdgeIds,
    dispatchPlans,
    selectedDetectionId,
    onSelectDetection,
    onToggleRoadBlocked,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || lastFittedScenarioRef.current === scenarioId) return;
    lastFittedScenarioRef.current = scenarioId;

    const points: Array<[number, number]> = [
      [telemetry.gnss.lat, telemetry.gnss.lon],
      ...detections.map((d): [number, number] => [d.groundCoord.lat, d.groundCoord.lon]),
      ...facilities.map((f): [number, number] => [f.coord.lat, f.coord.lon]),
    ];
    if (points.length > 1) {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 16 });
    }
  }, [scenarioId, telemetry.gnss.lat, telemetry.gnss.lon, detections, facilities]);

  return (
    <section
      aria-label="Georeferenced disaster detections, blocked roads, and accessible rescue routes map"
    >
      <div ref={containerRef} className="map-frame" />
    </section>
  );
}
