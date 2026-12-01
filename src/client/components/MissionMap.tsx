import { useEffect, useRef } from "react";
import L from "leaflet";
import type {
  Facility,
  GeoreferencedDetection,
  PriorityDispatchPlan,
  RoadGraph,
  UavTelemetry,
} from "../../core/types.js";
import {
  createOfflineGridLayer,
  renderMissionMapLayers,
} from "../map/mapRenderers.js";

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

/** Interactive Leaflet operational map synchronizing OSM tiles, hydrological vectors, and rescue paths. */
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

    const gridLayer = createOfflineGridLayer(theme);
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
    const layerGroup = layerGroupRef.current;
    if (!layerGroup) return;

    renderMissionMapLayers({
      layerGroup,
      telemetry,
      detections,
      roadGraph,
      facilities,
      blockedEdgeIds,
      dispatchPlans,
      selectedDetectionId,
      onSelectDetection,
      onToggleRoadBlocked,
    });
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
