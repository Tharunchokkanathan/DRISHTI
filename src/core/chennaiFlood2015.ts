export interface FloodTimelinePoint {
  date: string;
  era5RainMm: number;
  glofasDischargeM3s: number;
  cloudCoverPct: number;
  phaseLabel: string;
  historicalNote: string;
  sarInundationPct: number;
  criticalBridgesBlocked: boolean;
  arterialSubwaysBlocked: boolean;
}

/**
 * Verified historical Dec 2015 Chennai Flood timeline combining:
 * - Open-Meteo GloFAS v4 river discharge (m3/s) at 13.0124N, 80.2412E
 * - Open-Meteo ERA5 historical grid rainfall (mm)
 * - Documented IMD Tambaram (~494mm 24h) & Chembarambakkam (~29,000 cusecs) event milestones
 */
export const CHENNAI_2015_FLOOD_TIMELINE: FloodTimelinePoint[] = [
  {
    date: "2015-11-28",
    era5RainMm: 4.2,
    glofasDischargeM3s: 11.05,
    cloudCoverPct: 48,
    phaseLabel: "Pre-Surge Baseline",
    historicalNote: "Normal Adyar flow before deep depression landfall.",
    sarInundationPct: 8.5,
    criticalBridgesBlocked: false,
    arterialSubwaysBlocked: false,
  },
  {
    date: "2015-11-29",
    era5RainMm: 10.8,
    glofasDischargeM3s: 28.11,
    cloudCoverPct: 72,
    phaseLabel: "Depression Onset",
    historicalNote: "Heavy coastal squalls; optical EO begins cloud occlusion.",
    sarInundationPct: 16.2,
    criticalBridgesBlocked: false,
    arterialSubwaysBlocked: false,
  },
  {
    date: "2015-11-30",
    era5RainMm: 12.5,
    glofasDischargeM3s: 88.74,
    cloudCoverPct: 86,
    phaseLabel: "Reservoir Inflow Spike",
    historicalNote: "Low-lying Velachery marsh fringes begin waterlogging.",
    sarInundationPct: 34.0,
    criticalBridgesBlocked: false,
    arterialSubwaysBlocked: true,
  },
  {
    date: "2015-12-01",
    era5RainMm: 48.8,
    glofasDischargeM3s: 172.78,
    cloudCoverPct: 96,
    phaseLabel: "Reservoir Release & Surge",
    historicalNote:
      "IMD Tambaram ~494mm 24h peak rain; Chembarambakkam release surged to ~29,000 cusecs into Adyar.",
    sarInundationPct: 61.4,
    criticalBridgesBlocked: true,
    arterialSubwaysBlocked: true,
  },
  {
    date: "2015-12-02",
    era5RainMm: 57.9,
    glofasDischargeM3s: 269.4,
    cloudCoverPct: 98,
    phaseLabel: "Peak Catastrophic Flood",
    historicalNote:
      "GloFAS discharge peaked at 269.40 m3/s (~24x baseline); ISRO NRSC & UNOSAT mapped severe Adyar/Velachery inundation.",
    sarInundationPct: 74.8,
    criticalBridgesBlocked: true,
    arterialSubwaysBlocked: true,
  },
  {
    date: "2015-12-03",
    era5RainMm: 22.9,
    glofasDischargeM3s: 225.99,
    cloudCoverPct: 84,
    phaseLabel: "Sustained Rescue Phase",
    historicalNote:
      "Primary bridges remain submerged; boat & airlift relief corridors prioritized.",
    sarInundationPct: 66.5,
    criticalBridgesBlocked: true,
    arterialSubwaysBlocked: true,
  },
  {
    date: "2015-12-04",
    era5RainMm: 9.3,
    glofasDischargeM3s: 140.91,
    cloudCoverPct: 61,
    phaseLabel: "Gradual Recession",
    historicalNote: "Water receding along upper corridors; arterial roads reopening.",
    sarInundationPct: 45.2,
    criticalBridgesBlocked: true,
    arterialSubwaysBlocked: false,
  },
  {
    date: "2015-12-05",
    era5RainMm: 3.1,
    glofasDischargeM3s: 91.04,
    cloudCoverPct: 42,
    phaseLabel: "Post-Flood Triage",
    historicalNote: "Damage verification & medical relief dispatch phase.",
    sarInundationPct: 28.4,
    criticalBridgesBlocked: false,
    arterialSubwaysBlocked: false,
  },
  {
    date: "2015-12-06",
    era5RainMm: 1.4,
    glofasDischargeM3s: 81.79,
    cloudCoverPct: 31,
    phaseLabel: "Recovery Operations",
    historicalNote: "Optical EO restored; infrastructure repair prioritization.",
    sarInundationPct: 21.0,
    criticalBridgesBlocked: false,
    arterialSubwaysBlocked: false,
  },
];

export interface LiveEnvironmentSnapshot {
  source: "open-meteo-live" | "offline-fallback";
  fetchedAtIso: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  rainMm: number;
  windSpeedKmh: number;
  cloudCoverPct: number;
  riverDischargeM3s: number;
  recommendedSensor: "SAR Radar (Clouds Occlude Optical)" | "Optical EO + UAV RGB";
}

/**
 * Computes which road/bridge edge IDs are automatically submerged for a given
 * river discharge (m3/s) and scenario road graph.
 */
export function deriveBlockedEdgesFromDischarge(
  edges: Array<{ id: string; isBridgeOrUnderpass?: boolean }>,
  dischargeM3s: number
): string[] {
  if (dischargeM3s < 75) return [];
  if (dischargeM3s < 130) {
    return edges
      .filter((e) => e.id.includes("subway") || e.id.includes("causeway"))
      .map((e) => e.id);
  }
  return edges
    .filter((e) => e.isBridgeOrUnderpass)
    .map((e) => e.id);
}
