import { projectGroundToPixel } from "./georef.js";
import type { GeoPoint, GroundControlPoint, ScenarioPreset, UavTelemetry } from "./types.js";

function buildGcp(
  id: string,
  label: string,
  trueCoord: GeoPoint,
  telemetry: UavTelemetry,
  pixelNoiseU = 0,
  pixelNoiseV = 0
): GroundControlPoint {
  const px = projectGroundToPixel(trueCoord, telemetry);
  return {
    id,
    label,
    uPx: Number((px.uPx + pixelNoiseU).toFixed(1)),
    vPx: Number((px.vPx + pixelNoiseV).toFixed(1)),
    trueCoord,
  };
}

const adyarTelemetry: UavTelemetry = {
  timestampIso: "2026-12-01T08:42:15Z",
  gnss: {
    lat: 13.0124,
    lon: 80.2412,
    altitudeAGL_m: 120,
    horizontalAccuracyM: 1.6,
  },
  orientation: {
    yawDeg: 35,
    pitchDeg: -58,
    rollDeg: 1.2,
  },
  intrinsics: {
    focalLengthMm: 24,
    sensorWidthMm: 36,
    sensorHeightMm: 24,
    imageWidthPx: 1920,
    imageHeightPx: 1080,
    radialDistortionK1: -0.015,
  },
};

const ennoreTelemetry: UavTelemetry = {
  timestampIso: "2026-12-01T09:05:30Z",
  gnss: {
    lat: 13.2135,
    lon: 80.3208,
    altitudeAGL_m: 145,
    horizontalAccuracyM: 1.8,
  },
  orientation: {
    yawDeg: 112,
    pitchDeg: -65,
    rollDeg: -0.8,
  },
  intrinsics: {
    focalLengthMm: 28,
    sensorWidthMm: 36,
    sensorHeightMm: 24,
    imageWidthPx: 1920,
    imageHeightPx: 1080,
  },
};

const velacheryTelemetry: UavTelemetry = {
  timestampIso: "2026-12-01T09:18:45Z",
  gnss: {
    lat: 12.9798,
    lon: 80.2194,
    altitudeAGL_m: 110,
    horizontalAccuracyM: 1.5,
  },
  orientation: {
    yawDeg: 205,
    pitchDeg: -72,
    rollDeg: 0.5,
  },
  intrinsics: {
    focalLengthMm: 24,
    sensorWidthMm: 36,
    sensorHeightMm: 24,
    imageWidthPx: 1920,
    imageHeightPx: 1080,
  },
};

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "adyar-surge",
    name: "Adyar & Kotturpuram Flood Surge",
    region: "South Chennai Basin",
    disasterType: "Urban Flood",
    summary:
      "Post-cyclone river overflow across Kotturpuram Bridge with rooftop survivors, submerged ambulance approach, and cloud-penetrating SAR flood mask.",
    populationExposed: 4200,
    sarInundationPct: 61.4,
    hyperspectralAlert: "High turbidity + sewage mixing index (MNDWI 0.74)",
    telemetry: adyarTelemetry,
    detections: [
      {
        id: "det-ady-1",
        objectClass: "person",
        label: "Stranded family (3) on terrace",
        confidence: 0.94,
        bboxNorm: [310, 420, 395, 485],
        severity: "catastrophic",
        source: "uav_rgb",
        notes: "Water level above ground floor; requires immediate boat extraction.",
      },
      {
        id: "det-ady-2",
        objectClass: "person",
        label: "Elderly survivor waving",
        confidence: 0.91,
        bboxNorm: [340, 510, 415, 560],
        severity: "catastrophic",
        source: "uav_rgb",
      },
      {
        id: "det-ady-3",
        objectClass: "bridge",
        label: "Kotturpuram Bridge submerged",
        confidence: 0.96,
        bboxNorm: [520, 350, 660, 620],
        severity: "catastrophic",
        source: "sar_radar",
        notes: "SAR backscatter drop confirms 1.4m water over deck.",
      },
      {
        id: "det-ady-4",
        objectClass: "vehicle",
        label: "Stalled utility truck",
        confidence: 0.89,
        bboxNorm: [640, 240, 740, 350],
        severity: "major",
        source: "uav_rgb",
      },
      {
        id: "det-ady-5",
        objectClass: "building",
        label: "Substation wall breach",
        confidence: 0.87,
        bboxNorm: [190, 670, 320, 810],
        severity: "major",
        source: "optical_eo",
      },
      {
        id: "det-ady-6",
        objectClass: "flood_zone",
        label: "SAR Standing Inundation Zone",
        confidence: 0.95,
        bboxNorm: [440, 460, 690, 790],
        severity: "major",
        source: "sar_radar",
      },
    ],
    groundControlPoints: [
      buildGcp("gcp-a1", "Kotturpuram Bridge Pier", { lat: 13.0132, lon: 80.2419 }, adyarTelemetry, 4.2, -3.1),
      buildGcp("gcp-a2", "Canal Junction Corner", { lat: 13.0129, lon: 80.2407 }, adyarTelemetry, -3.5, 5.0),
      buildGcp("gcp-a3", "Anna Library Gate", { lat: 13.0137, lon: 80.2423 }, adyarTelemetry, 2.8, 2.4),
      buildGcp("gcp-a4", "Substation Roof Marker", { lat: 13.0134, lon: 80.2414 }, adyarTelemetry, -4.1, -2.6),
    ],
    roadGraph: {
      nodes: [
        { id: "ndrf-guindy", name: "Guindy NDRF Depot", coord: { lat: 13.0086, lon: 80.2206 } },
        { id: "hosp-adyar", name: "Adyar Emergency Hospital", coord: { lat: 13.0063, lon: 80.2565 } },
        { id: "shelter-anna", name: "Anna Univ Relief Shelter", coord: { lat: 13.0112, lon: 80.2356 } },
        { id: "junc-kottur", name: "Kotturpuram Approach", coord: { lat: 13.0127, lon: 80.2416 } },
        { id: "junc-sardar", name: "Sardar Patel Rd Link", coord: { lat: 13.0094, lon: 80.2472 } },
        { id: "junc-lb", name: "LB Road High Ground", coord: { lat: 13.0044, lon: 80.2512 } },
        { id: "junc-vel", name: "Gandhi Mandapam Flyover", coord: { lat: 13.0059, lon: 80.2335 } },
      ],
      edges: [
        { id: "edge-kottur-bridge", name: "Kotturpuram Canal Bridge", from: "shelter-anna", to: "junc-kottur", isBridgeOrUnderpass: true, initiallyBlocked: true },
        { id: "edge-sp-west", name: "Sardar Patel Elevated Rd", from: "ndrf-guindy", to: "junc-vel" },
        { id: "edge-vel-shelter", name: "Gandhi Mandapam Rd", from: "junc-vel", to: "shelter-anna" },
        { id: "edge-vel-sp", name: "Madhya Kailash Flyover", from: "junc-vel", to: "junc-sardar" },
        { id: "edge-sp-kottur", name: "Riverbank Service Rd", from: "junc-sardar", to: "junc-kottur" },
        { id: "edge-lb-hosp", name: "LB Road Corridor", from: "junc-sardar", to: "junc-lb" },
        { id: "edge-lb-end", name: "Hospital Access Ave", from: "junc-lb", to: "hosp-adyar" },
      ],
    },
    facilities: [
      { id: "fac-a1", name: "Guindy NDRF Depot", type: "ndrf_base", nodeId: "ndrf-guindy", coord: { lat: 13.0086, lon: 80.2206 }, capacityLabel: "6 Boats · 24 Personnel" },
      { id: "fac-a2", name: "Adyar Emergency Hospital", type: "hospital", nodeId: "hosp-adyar", coord: { lat: 13.0063, lon: 80.2565 }, capacityLabel: "18 Trauma Beds" },
      { id: "fac-a3", name: "Anna Univ Relief Shelter", type: "shelter", nodeId: "shelter-anna", coord: { lat: 13.0112, lon: 80.2356 }, capacityLabel: "450 Evacuees" },
    ],
  },
  {
    id: "ennore-surge",
    name: "Ennore Creek Industrial Surge",
    region: "North Chennai Coast",
    disasterType: "Coastal Cyclone & Surge",
    summary:
      "Cyclonic storm surge overtopping Ennore creek embankment with hyperspectral hydrocarbon slick detection and cut-off fishing hamlet.",
    populationExposed: 2850,
    sarInundationPct: 54.2,
    hyperspectralAlert: "Hydrocarbon sheen anomaly (SWIR 1650nm peak)",
    telemetry: ennoreTelemetry,
    detections: [
      {
        id: "det-enn-1",
        objectClass: "person",
        label: "Fishermen stranded near jetty",
        confidence: 0.93,
        bboxNorm: [390, 440, 470, 505],
        severity: "catastrophic",
        source: "uav_rgb",
      },
      {
        id: "det-enn-2",
        objectClass: "flood_zone",
        label: "Hyperspectral Oil/Water Plume",
        confidence: 0.92,
        bboxNorm: [250, 260, 460, 580],
        severity: "catastrophic",
        source: "hyperspectral",
        notes: "ISRO hyperspectral signature indicates industrial runoff.",
      },
      {
        id: "det-enn-3",
        objectClass: "road_segment",
        label: "Ennore Express Causeway",
        confidence: 0.95,
        bboxNorm: [580, 390, 700, 680],
        severity: "major",
        source: "sar_radar",
      },
      {
        id: "det-enn-4",
        objectClass: "building",
        label: "Cold storage roof collapse",
        confidence: 0.88,
        bboxNorm: [210, 620, 360, 770],
        severity: "major",
        source: "optical_eo",
      },
    ],
    groundControlPoints: [
      buildGcp("gcp-e1", "Creek Sluice Pillar", { lat: 13.2131, lon: 80.3215 }, ennoreTelemetry, 3.4, -2.8),
      buildGcp("gcp-e2", "Jetty Bollard North", { lat: 13.2134, lon: 80.3211 }, ennoreTelemetry, -2.9, 4.1),
      buildGcp("gcp-e3", "Causeway Milestone 4", { lat: 13.2128, lon: 80.3220 }, ennoreTelemetry, 3.8, 2.9),
      buildGcp("gcp-e4", "Depot Roof Corner", { lat: 13.2138, lon: 80.3218 }, ennoreTelemetry, -3.2, -3.5),
    ],
    roadGraph: {
      nodes: [
        { id: "ndrf-ennore", name: "Tiruvottiyur NDRF Unit", coord: { lat: 13.1682, lon: 80.3012 } },
        { id: "hosp-stanley", name: "North Port Medical Camp", coord: { lat: 13.1950, lon: 80.3090 } },
        { id: "junc-creek", name: "Ennore Creek Hamlet", coord: { lat: 13.2130, lon: 80.3215 } },
        { id: "junc-manali", name: "Manali Refinery Bypass", coord: { lat: 13.2041, lon: 80.2895 } },
        { id: "junc-thermal", name: "Thermal Plant Flyover", coord: { lat: 13.2212, lon: 80.3125 } },
      ],
      edges: [
        { id: "edge-express-causeway", name: "Ennore Express Causeway", from: "hosp-stanley", to: "junc-creek", isBridgeOrUnderpass: true, initiallyBlocked: true },
        { id: "edge-ndrf-stanley", name: "Coastal Highway South", from: "ndrf-ennore", to: "hosp-stanley" },
        { id: "edge-stanley-manali", name: "Manali Link Rd", from: "hosp-stanley", to: "junc-manali" },
        { id: "edge-manali-thermal", name: "Outer Industrial Ring", from: "junc-manali", to: "junc-thermal" },
        { id: "edge-thermal-creek", name: "North Causeway Approach", from: "junc-thermal", to: "junc-creek" },
      ],
    },
    facilities: [
      { id: "fac-e1", name: "Tiruvottiyur NDRF Unit", type: "ndrf_base", nodeId: "ndrf-ennore", coord: { lat: 13.1682, lon: 80.3012 }, capacityLabel: "4 Hovercraft · Hazmat Team" },
      { id: "fac-e2", name: "North Port Medical Camp", type: "hospital", nodeId: "hosp-stanley", coord: { lat: 13.1950, lon: 80.3090 }, capacityLabel: "12 Emergency Bays" },
    ],
  },
  {
    id: "velachery-basin",
    name: "Velachery & Pallikaranai Flash Flood",
    region: "Velachery Wetland Zone",
    disasterType: "Flash Flood",
    summary:
      "Rapid marsh backflow blocking Velachery subway with stranded school bus and flooded ground-floor apartments.",
    populationExposed: 6100,
    sarInundationPct: 68.9,
    hyperspectralAlert: "Suspended silt plume across marsh outflow (NDWI 0.81)",
    telemetry: velacheryTelemetry,
    detections: [
      {
        id: "det-vel-1",
        objectClass: "vehicle",
        label: "Stranded passenger bus",
        confidence: 0.95,
        bboxNorm: [440, 470, 540, 595],
        severity: "catastrophic",
        source: "uav_rgb",
      },
      {
        id: "det-vel-2",
        objectClass: "person",
        label: "Passengers on bus roof (5)",
        confidence: 0.92,
        bboxNorm: [410, 495, 455, 565],
        severity: "catastrophic",
        source: "uav_rgb",
      },
      {
        id: "det-vel-3",
        objectClass: "road_segment",
        label: "Velachery Railway Subway",
        confidence: 0.97,
        bboxNorm: [600, 380, 740, 620],
        severity: "catastrophic",
        source: "sar_radar",
      },
      {
        id: "det-vel-4",
        objectClass: "building",
        label: "Apartment basement flooded",
        confidence: 0.90,
        bboxNorm: [210, 260, 355, 415],
        severity: "major",
        source: "optical_eo",
      },
    ],
    groundControlPoints: [
      buildGcp("gcp-v1", "100ft Road Median", { lat: 12.9794, lon: 80.2191 }, velacheryTelemetry, 2.5, -2.2),
      buildGcp("gcp-v2", "MRTS Station Ramp", { lat: 12.9791, lon: 80.2197 }, velacheryTelemetry, -3.1, 3.0),
      buildGcp("gcp-v3", "Marsh Culvert Gate", { lat: 12.9797, lon: 80.2188 }, velacheryTelemetry, 2.2, 2.9),
      buildGcp("gcp-v4", "Clinic Terrace Mark", { lat: 12.9799, lon: 80.2195 }, velacheryTelemetry, -2.6, -2.5),
    ],
    roadGraph: {
      nodes: [
        { id: "hosp-velachery", name: "Velachery Trauma Center", coord: { lat: 12.9815, lon: 80.2275 } },
        { id: "ndrf-pallavaram", name: "Pallavaram Relief Hub", coord: { lat: 12.9675, lon: 80.1891 } },
        { id: "junc-subway", name: "Velachery Main Sector", coord: { lat: 12.9795, lon: 80.2192 } },
        { id: "junc-taramani", name: "Taramani Elevated Link", coord: { lat: 12.9870, lon: 80.2360 } },
        { id: "junc-medavakkam", name: "Medavakkam High Rd", coord: { lat: 12.9688, lon: 80.2122 } },
      ],
      edges: [
        { id: "edge-vel-subway", name: "Velachery Railway Subway", from: "hosp-velachery", to: "junc-subway", isBridgeOrUnderpass: true, initiallyBlocked: true },
        { id: "edge-hosp-taramani", name: "Taramani Bypass", from: "hosp-velachery", to: "junc-taramani" },
        { id: "edge-taramani-med", name: "IT Corridor Elevated Loop", from: "junc-taramani", to: "junc-medavakkam" },
        { id: "edge-med-main", name: "South Ridge Road", from: "junc-medavakkam", to: "junc-subway" },
        { id: "edge-ndrf-med", name: "Radial Road Elevated", from: "ndrf-pallavaram", to: "junc-medavakkam" },
      ],
    },
    facilities: [
      { id: "fac-v1", name: "Velachery Trauma Center", type: "hospital", nodeId: "hosp-velachery", coord: { lat: 12.9815, lon: 80.2275 }, capacityLabel: "24 Beds · Ambulance Bay" },
      { id: "fac-v2", name: "Pallavaram Relief Hub", type: "ndrf_base", nodeId: "ndrf-pallavaram", coord: { lat: 12.9675, lon: 80.1891 }, capacityLabel: "5 Boats · 30 Responders" },
    ],
  },
  {
    id: "chennai-seismic-collapse",
    name: "Guindy & Saidapet Seismic Collapse",
    region: "Central Industrial Fault Zone",
    disasterType: "Earthquake",
    summary:
      "Post-tremor structural pancake collapse at multi-storey workshop, damaged flyover ramp, and ruptured transit arterial.",
    populationExposed: 7400,
    sarInundationPct: 12.5,
    hyperspectralAlert: "Silica dust & ruptured gas-line thermal anomaly along Guindy estate",
    telemetry: adyarTelemetry,
    detections: [
      {
        id: "det-eq-1",
        objectClass: "building",
        label: "Partially collapsed industrial wing",
        confidence: 0.96,
        bboxNorm: [250, 310, 440, 515],
        severity: "catastrophic",
        source: "uav_rgb",
      },
      {
        id: "det-eq-2",
        objectClass: "person",
        label: "Trapped workers at stairwell void (4)",
        confidence: 0.93,
        bboxNorm: [340, 380, 410, 460],
        severity: "catastrophic",
        source: "uav_rgb",
      },
      {
        id: "det-eq-3",
        objectClass: "bridge",
        label: "Kathipara ramp expansion joint shear",
        confidence: 0.91,
        bboxNorm: [580, 520, 725, 740],
        severity: "major",
        source: "optical_eo",
      },
      {
        id: "det-eq-4",
        objectClass: "vehicle",
        label: "Crushed emergency van under masonry",
        confidence: 0.89,
        bboxNorm: [510, 290, 620, 430],
        severity: "major",
        source: "uav_rgb",
      },
    ],
    groundControlPoints: [
      buildGcp("gcp-q1", "Guindy Industrial Clock Tower", { lat: 13.0132, lon: 80.2419 }, adyarTelemetry, 1.4, -1.6),
      buildGcp("gcp-q2", "Anna Flyover North Pier", { lat: 13.0129, lon: 80.2407 }, adyarTelemetry, -2.0, 1.9),
      buildGcp("gcp-q3", "CIPET Campus Roof Marker", { lat: 13.0137, lon: 80.2423 }, adyarTelemetry, 0.9, 1.3),
      buildGcp("gcp-q4", "Substation Concrete Pad", { lat: 13.0134, lon: 80.2414 }, adyarTelemetry, -1.5, -1.1),
    ],
    roadGraph: {
      nodes: [
        { id: "hosp-guindy", name: "Guindy Trauma Wing", coord: { lat: 13.0102, lon: 80.2321 } },
        { id: "ndrf-ashok", name: "Ashok Nagar Heavy USAR", coord: { lat: 13.0218, lon: 80.2286 } },
        { id: "junc-workshop", name: "Guindy Collapse Zone", coord: { lat: 13.0128, lon: 80.2413 } },
        { id: "junc-ring", name: "Mount Road Detour Loop", coord: { lat: 13.0191, lon: 80.2475 } },
      ],
      edges: [
        { id: "edge-eq-flyover", name: "Kathipara Flyover Ramp", from: "hosp-guindy", to: "junc-workshop", isBridgeOrUnderpass: true, initiallyBlocked: true },
        { id: "edge-eq-hosp-ring", name: "Inner Ring East", from: "hosp-guindy", to: "junc-ring" },
        { id: "edge-eq-ring-work", name: "Sardar Patel Arterial", from: "junc-ring", to: "junc-workshop" },
        { id: "edge-eq-ndrf-ring", name: "Ashok Nagar Arterial", from: "ndrf-ashok", to: "junc-ring" },
      ],
    },
    facilities: [
      { id: "fac-q1", name: "Guindy Trauma Wing", type: "hospital", nodeId: "hosp-guindy", coord: { lat: 13.0102, lon: 80.2321 }, capacityLabel: "30 Beds · Trauma OT" },
      { id: "fac-q2", name: "Ashok Nagar Heavy USAR", type: "ndrf_base", nodeId: "ndrf-ashok", coord: { lat: 13.0218, lon: 80.2286 }, capacityLabel: "USAR Cranes · Canine Team" },
    ],
  },
];

export function getScenarioById(id: string): ScenarioPreset {
  return SCENARIO_PRESETS.find((s) => s.id === id) ?? SCENARIO_PRESETS[0];
}
