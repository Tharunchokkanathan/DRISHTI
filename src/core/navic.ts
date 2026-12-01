import {
  encodeNmeaPacket,
  parseNmeaSentence,
  type GGAPacket,
} from "nmea-simple";

export interface NavicTelemetrySummary {
  rawSentence: string;
  sentenceType: string;
  talkerId: string;
  constellation: string;
  checksumValid: boolean;
  lat: number | null;
  lon: number | null;
  altitudeM: number | null;
  hdop: number;
  satellitesInView: number;
  fixType: string;
  modeledUncertaintyM: number;
  benchmarkLabel: "NavIC-modeled benchmark data";
}

function talkerToConstellation(talkerId: string): string {
  switch (talkerId.toUpperCase()) {
    case "GI":
      return "NavIC (IRNSS)";
    case "GN":
      return "Multi-GNSS + NavIC";
    case "GP":
      return "GPS";
    case "GL":
      return "GLONASS";
    case "GA":
      return "Galileo";
    default:
      return `GNSS (${talkerId || "UNK"})`;
  }
}

/**
 * Generates a valid checksummed ISRO NavIC ($GIGGA) NMEA 0183 sentence
 * for deterministic UAV GNSS benchmark telemetry.
 */
export function buildNavicGgaSentence(params: {
  lat: number;
  lon: number;
  altitudeM: number;
  hdop?: number;
  satellitesInView?: number;
  timestampIso?: string;
}): string {
  const hdop = params.hdop ?? 1.1;
  const satellitesInView = params.satellitesInView ?? 9;
  const packet: GGAPacket = {
    sentenceId: "GGA",
    talkerId: "GI",
    time: params.timestampIso ? new Date(params.timestampIso) : new Date(),
    latitude: params.lat,
    longitude: params.lon,
    fixType: "fix",
    satellitesInView,
    horizontalDilution: hdop,
    altitudeMeters: params.altitudeM,
    geoidalSeperation: -85.4,
  };
  return encodeNmeaPacket(packet, "GI");
}

/**
 * Parses an NMEA 0183 sentence ($GIGGA, $GNRMC, $GNGSA, etc.) using nmea-simple
 * and calculates modeled NavIC horizontal positional uncertainty in metres.
 */
export function parseNavicNmea(sentence: string): NavicTelemetrySummary {
  const trimmed = sentence.trim();
  const packet = parseNmeaSentence(trimmed);
  const talkerId = (packet.talkerId ?? trimmed.slice(1, 3)).toUpperCase();
  const constellation = talkerToConstellation(talkerId);

  let lat: number | null = null;
  let lon: number | null = null;
  let altitudeM: number | null = null;
  let hdop = 1.2;
  let satellitesInView = 8;
  let fixType = "fix";

  if (packet.sentenceId === "GGA") {
    lat = Number(packet.latitude.toFixed(7));
    lon = Number(packet.longitude.toFixed(7));
    altitudeM = Number(packet.altitudeMeters.toFixed(2));
    hdop = Number((packet.horizontalDilution || 1.2).toFixed(2));
    satellitesInView = packet.satellitesInView || 8;
    fixType = packet.fixType;
  } else if (packet.sentenceId === "RMC") {
    lat = Number(packet.latitude.toFixed(7));
    lon = Number(packet.longitude.toFixed(7));
    fixType = packet.status === "valid" ? "valid" : "void";
  } else if (packet.sentenceId === "GSA") {
    hdop = Number((packet.HDOP || 1.3).toFixed(2));
    satellitesInView = packet.satellites.filter(Boolean).length || 7;
    fixType = packet.fixMode || "3D";
  } else if (packet.sentenceId === "GNS") {
    lat = Number(packet.latitude.toFixed(7));
    lon = Number(packet.longitude.toFixed(7));
    altitudeM = Number(packet.altitudeMeters.toFixed(2));
    hdop = Number((packet.horizontalDilution || 1.2).toFixed(2));
    satellitesInView = packet.satellitesInView || 9;
  }

  // NavIC L5 + S-band modeled UERE ~ 1.45m * HDOP
  const baseUereM = talkerId === "GI" || talkerId === "GN" ? 1.45 : 1.9;
  const modeledUncertaintyM = Number(
    Math.max(0.8, Math.min(25, hdop * baseUereM)).toFixed(2)
  );

  return {
    rawSentence: trimmed,
    sentenceType: packet.sentenceId,
    talkerId,
    constellation,
    checksumValid: Boolean(packet.chxOk),
    lat,
    lon,
    altitudeM,
    hdop,
    satellitesInView,
    fixType,
    modeledUncertaintyM,
    benchmarkLabel: "NavIC-modeled benchmark data",
  };
}
