# DRISHTI-EO — Agentic AI Disaster Assessment & Emergency Response System

**Live Deployed Demo:** [https://drishti-ai-peach.vercel.app](https://drishti-ai-peach.vercel.app)  
**Repository:** [https://github.com/Tharunchokkanathan/DRISHTI](https://github.com/Tharunchokkanathan/DRISHTI)

---

## 1. Chosen Vertical

**Disaster Management & Earth Observation Response (ISRO Disaster Management Support Programme — DMSP Vertical).**  
DRISHTI-EO serves **four specialized responder personas** — **NDRF Swift-Water Rescue**, **108 Trauma & Medical Dispatch**, **ISRO / UAV GIS Analysts**, and **District Incident Commanders** — across multi-hazard corridors covering **Urban Floods (Adyar/Kotturpuram), Coastal Cyclone Surge (Ennore Creek), Flash Floods (Velachery/Pallikaranai), and Seismic Structural Collapse (Guindy Industrial Fault Zone)**.

---

## 2. Approach and Logic

Rather than wrapping a static prompt around hardcoded mock text, DRISHTI-EO decouples **deterministic geospatial math**, **persona/constraint context adaptation**, and **multi-agent AI reasoning**:

1. **Context-Aware Responder Assistant (`src/core/contextAssistant.ts` & `POST /api/assistant/ask`):**
   - Evaluates the responder's **active role** and **unit/vehicle clearance** (`Inflatable Rescue Boat ≤ 350 m³/s`, `4x4 High-Clearance Ambulance ≤ 135 m³/s`, `Heavy 10T Fire Tender ≤ 90 m³/s`) alongside live river discharge, cloud occlusion (`≥ 55%` triggers mandatory SAR radar), and Georef calibration (`MPE ≤ 10m`).
   - Computes an operational verdict (`GO`, `CAUTION`, `REROUTE`), recommended staging corridor, sensor directive, and grounded rationale points, optionally synthesized via **Gemini Interactions API (`gemini-4-hydrogen` / `gemini-3.5-flash-lite`)**.
2. **3D Pinhole Camera Photogrammetry (`src/core/georef.ts`):**
   - Converts normalized object bounding boxes `[ymin, xmin, ymax, xmax]` into pixel centers `(u, v)`, applies radial distortion correction (`k1`), rotates the optical ray through 3D gimbal Euler angles (`roll`, `pitch`, `yaw`), intersects the ground plane at UAV altitude (`AGL`), and projects metric ENU offsets to **WGS84 `(lat, lon)`** coordinates while verifying **Mean Positional Error (MPE) ≤ 10.0 metres**.
3. **ISRO NavIC (IRNSS) NMEA Telemetry Modeling (`src/core/navic.ts`):**
   - Uses `nmea-simple` to encode and decode checksummed `$GIGGA` / `$GNRMC` / `$GNGSA` sentences, mapping HDOP and constellation talker IDs (`GI` = NavIC) into horizontal uncertainty bounds (`±m`).
4. **Real 2015 Chennai Flood + Live Open-Meteo Hydrology (`src/core/chennaiFlood2015.ts`):**
   - Integrates verified **Nov 28 – Dec 6, 2015** GloFAS river discharge (`11.05 m³/s` → `269.40 m³/s` peak on Dec 2) and ERA5 rainfall alongside IMD Tambaram (~494 mm) / Chembarambakkam (~29,000 cusecs) milestones, plus live Open-Meteo Weather & Flood API telemetry (`GET /api/env/chennai`).
   - Discharge thresholds automatically trip submerged bridges/subways (`deriveBlockedEdgesFromDischarge`) and recompute rescue detours.
5. **Flood-Aware A\* Spatial Routing & Constrained Fleet Allocation (`src/core/spatialRouting.ts`):**
   - Clusters detections within 220 m, runs shortest-path A\* over the road network avoiding flooded/collapsed segments, computes detour factors (or falls back to boat/airlift vectors when isolated), tracks finite fleet inventory (`rescueBoats`, `ambulances`, `ndrfTeams`, `medicalKits`, `uavRelayUnits` remaining vs total), and ranks zones (`P1-CRITICAL`, `P2-URGENT`, `P3-MONITOR`).

---

## 3. How the Solution Works

```text
[UAV Frame/Video + Optical/SAR/Hyperspectral + Open-Meteo + NavIC $GIGGA + User Context]
                                  │
                                  ▼
   Agent 1: Perception & EO Interpreter  (@google/genai · gemini-4-hydrogen / gemini-3.5-flash-lite)
                                  │
                                  ▼
   Agent 2: 3D Georeferencing Tool       (Pinhole Ray Projection · MPE <= 10m)
                                  │
                                  ▼
   Agent 3: Multi-Temporal SAR Analyst   (Optical Cloud Gate + SAR Inundation)
                                  │
                                  ▼
   Agent 4: Spatial Reasoning & A*       (Flood-Blocked Detours & Facility ETA)
                                  │
                                  ▼
   Agent 5: Context Responder Commander  (Persona Verdict GO/CAUTION/REROUTE + GeoJSON / CSV / WebM)
```

- **Modular Frontend (`src/client/`):** Zero inline styles, strict `oxlint` (`typescript + react + jsx-a11y + react-hooks`), React + Vite + Leaflet + OpenStreetMap + offline Chennai hydrological vector layers (`src/core/chennaiVector.ts`, `mapRenderers.ts`), real pixel-delta Edge CV frame triage (`src/core/edgeVision.ts` + live Gemini canvas frame scanner in `VideoEdgeLab.tsx`), composable hooks (`useMissionController.ts`, `useLiveUavFlight.ts`, `useHydrologyReplay.ts`), `NavicDecoderCard.tsx`, `ErrorBoundary`, and accessible floating glassmorphism dock (`FloatingDock.tsx`) across 5 interactive views (`Mission`, `EO / SAR`, `Edge UAV`, `Georef 10m`, `Agents`).
- **Hardened Backend (`src/server/` & `api/index.ts`):** Hono TypeScript API with shared deterministic mission pipeline (`src/core/missionBuilder.ts`) and Zod schema parser (`parseJsonBody`), deployed on **Vercel** (`getRequestListener`) and containerized for **Google Cloud Run** (`Dockerfile`, `PORT=8080`).

---

## 4. Assumptions Made

1. **Flat Local Ground Approximation:** 3D pinhole projection intersects a local horizontal ground plane at `altitudeAGL_m` rather than a full DEM terrain mesh (accurate within `< 2m` across flat coastal Chennai basins).
2. **NavIC & Benchmark Scenarios:** Built-in Chennai flood corridors, GCPs, and `$GIGGA` NMEA sentences are explicitly labeled as **NavIC-modeled benchmark data** anchored to real Chennai coordinates and verified Dec 2015 Open-Meteo GloFAS/ERA5 hydrology.
3. **Vehicle Discharge Gates:** Default flood wading thresholds (`90 m³/s` heavy truck, `135 m³/s` 4x4 ambulance, `350 m³/s` inflatable boat) model typical embankment submergence levels mapped to Adyar GloFAS gauge flow.
4. **Resilient AI Fallback:** When `GEMINI_API_KEY` is configured on the server, `gemini-4-hydrogen` / `gemini-3.5-flash-lite` handles multimodal perception, tactical Q&A, and commander briefs via the `@google/genai` Interactions API; if absent or unavailable, deterministic tool engines guarantee full operation.

---

## 5. Verification, Security & Local Run

- **Tests, Coverage & Linting (`vitest`, `@vitest/coverage-v8`, `oxlint`, `tsc`):** 35 unit, API, security, Edge CV, context-assistant, and UI accessibility tests across 11 suites with V8 coverage reporting, strict TypeScript (`noUnusedLocals`, `noUnusedParameters`), and strict `oxlint` (`170` rules, zero warnings).
- **Security & License:** MIT [LICENSE](LICENSE) and [SECURITY.md](SECURITY.md) included; `GEMINI_API_KEY` stays strictly server-side, with 3 MB request cap (`HTTP 413`), per-IP rate limiting (`HTTP 429`), strict Zod schemas (`HTTP 400`), upload magic-byte verification, CSV formula neutralization, HSTS, CSP, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.

```bash
npm install
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run dev
```

*(Copy `.env.example` to `.env` and set `GEMINI_API_KEY` locally for live Gemini calls.)*
