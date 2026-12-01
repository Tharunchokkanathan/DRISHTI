import type { GeoPoint } from "./types.js";

export interface ChennaiVectorLayer {
  coastline: GeoPoint[];
  adyarRiver: GeoPoint[];
  ennoreCreek: GeoPoint[];
  pallikaranaiMarsh: GeoPoint[];
}

/**
 * Lightweight offline-safe Chennai hydrological & coastal vector overlay.
 * Renders cleanly beneath Leaflet markers even when external OSM tiles are slow or offline.
 */
export const CHENNAI_VECTOR_LAYERS: ChennaiVectorLayer = {
  coastline: [
    { lat: 12.950, lon: 80.259 },
    { lat: 12.982, lon: 80.268 },
    { lat: 13.011, lon: 80.275 },
    { lat: 13.048, lon: 80.282 },
    { lat: 13.092, lon: 80.294 },
    { lat: 13.145, lon: 80.306 },
    { lat: 13.198, lon: 80.321 },
    { lat: 13.226, lon: 80.331 },
    { lat: 13.252, lon: 80.338 },
  ],
  adyarRiver: [
    { lat: 13.014, lon: 80.205 },
    { lat: 13.0145, lon: 80.221 },
    { lat: 13.0138, lon: 80.235 },
    { lat: 13.013, lon: 80.2416 },
    { lat: 13.0118, lon: 80.252 },
    { lat: 13.0112, lon: 80.264 },
    { lat: 13.011, lon: 80.275 },
  ],
  ennoreCreek: [
    { lat: 13.219, lon: 80.292 },
    { lat: 13.216, lon: 80.305 },
    { lat: 13.214, lon: 80.316 },
    { lat: 13.213, lon: 80.322 },
    { lat: 13.215, lon: 80.329 },
  ],
  pallikaranaiMarsh: [
    { lat: 12.976, lon: 80.214 },
    { lat: 12.974, lon: 80.227 },
    { lat: 12.962, lon: 80.232 },
    { lat: 12.953, lon: 80.221 },
    { lat: 12.961, lon: 80.210 },
  ],
};
