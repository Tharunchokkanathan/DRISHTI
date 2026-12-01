# DRISHTI-EO — Agentic AI Disaster Assessment & Emergency Response System

**Live Deployed Demo:** [https://drishti-ai-peach.vercel.app](https://drishti-ai-peach.vercel.app)  
**Repository:** [https://github.com/Tharunchokkanathan/DRISHTI](https://github.com/Tharunchokkanathan/DRISHTI)

---

## 1. Chosen Vertical

**Disaster Management & Earth Observation Response (ISRO Disaster Management Support Programme — DMSP Vertical).**  
DRISHTI-EO serves **Emergency Incident Commanders, NDRF Rescue Coordinators, and UAV/GIS Analysts** responding to severe urban and coastal floods across Chennai (Adyar/Kotturpuram, Ennore Industrial Creek, and Velachery/Pallikaranai).

---

## 2. Approach and Logic

Rather than wrapping a single chat prompt around static mock text, DRISHTI-EO decouples **deterministic geospatial & photogrammetric math** from **multi-agent multimodal AI reasoning**:

1. **3D Pinhole Camera Photogrammetry (`src/core/georef.ts`):**
   - Converts normalized object bounding boxes `[ymin, xmin, ymax, xmax]` into pixel centers `(u, v)`, applies radial distortion correction (`k1`), rotates the optical ray through 3D gimbal Euler angles (`roll`, `pitch`, `yaw`), intersects the ground plane at UAV altitude (`AGL`), and converts metric East-North-Up (ENU) offsets to **WGS84 `(lat, lon)`** coordinates.
   - Evaluates projected ground locations against known Ground Control Points (GCPs) in real time to verify **Mean Positional Error (MPE) ≤ 10.0 metres**.
2. **ISRO NavIC (IRNSS) NMEA Telemetry Modeling (`src/core/navic.ts`):**
   - Uses `nmea-simple` to encode and decode checksummed `$GIGGA` / `$GNRMC` / `$GNGSA` sentences, mapping HDOP and constellation talker IDs (`GI` = NavIC) into horizontal uncertainty bounds (`±m`).
3. **Real 2015 Chennai Flood + Live Open-Meteo Hydrology (`src/core/chennaiFlood2015.ts`):**
   - Integrates verified **Nov 28 – Dec 6, 2015** GloFAS river discharge (`11.05 m³/s` → `269.40 m³/s` peak on Dec 2) and ERA5 rainfall alongside IMD Tambaram (~494 mm) / Chembarambakkam (~29,000 cusecs) milestones, plus live Open-Meteo Weather & Flood API telemetry (`GET /api/env/chennai`).
   - Discharge thresholds automatically trip submerged bridges/subways (`deriveBlockedEdgesFromDischarge`) and dynamically recompute rescue detours.
4. **Flood-Aware A* Spatial Routing & Priority Scoring (`src/core/spatialRouting.ts`):**
   - Clusters detections within 220 m, runs shortest-path A* over the road network avoiding flooded segments, computes detour factors (or falls back to boat/airlift vectors when cut off), and ranks zones (`P1-CRITICAL`, `P2-URGENT`, `P3-MONITOR`) using stranded population exposure, structural damage severity, and isolation penalties.

---

## 3. How the Solution Works

```text
[UAV Frame/Video + Optical/SAR/Hyperspectral + Open-Meteo + NavIC $GIGGA]
                                  │
                                  ▼
   Agent 1: Perception & EO Interpreter  (@google/genai · gemini-4-hydrogen)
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
   Agent 5: Explainable Commander        (Resource Orders + GeoJSON / CSV / WebM)
```

- **Frontend (`src/client/`):** Built with React + Vite + Leaflet + OpenStreetMap + offline Chennai hydrological vector layers (`src/core/chennaiVector.ts`) and an accessible floating glassmorphism dock (`FloatingDock.tsx`) across 5 interactive tabs:
  - **Mission:** Synchronized Leaflet map, live SOS pin drop, clickable flooded-road toggles, 2015/Live flood replay bar, and priority dispatch queue.
  - **EO / SAR:** Multi-temporal swipe comparator (Pre-Disaster Optical vs SAR Radar & Hyperspectral).
  - **Edge UAV:** Browser-side bounding-box video stream with FPS/bandwidth metrics, UAV image upload (`gemini-4-hydrogen`), and downloadable annotated `.webm` export.
  - **Georef 10m:** Interactive altitude/yaw/pitch/roll/focal-length sliders, live GCP error table, and ISRO NavIC `$GIGGA` NMEA decoder.
  - **Agents:** Inspectable 5-agent execution payloads and 1-click **RFC-7946 GeoJSON** and **injection-safe CSV** downloads.
- **Backend (`src/server/` & `api/index.ts`):** Hono TypeScript API deployed cleanly on both **Vercel** (`getRequestListener`) and **Google Cloud Run** (`Dockerfile`, `PORT=8080`).

---

## 4. Assumptions Made

1. **Flat Local Ground Approximation:** 3D pinhole projection intersects a local horizontal ground plane at `altitudeAGL_m` rather than a full DEM terrain mesh (accurate within `< 2m` across flat coastal Chennai basins).
2. **NavIC & Benchmark Scenarios:** Built-in Chennai flood corridors, GCPs, and `$GIGGA` NMEA sentences are explicitly labeled as **NavIC-modeled benchmark data** anchored to real Chennai coordinates and verified Dec 2015 Open-Meteo GloFAS/ERA5 hydrology.
3. **Edge Inference Telemetry:** Browser `<canvas>` frame overlays model an embedded Jetson Orin Nano INT8 delta-keyframe triage budget; users can upload live UAV photos/videos for real-time tracking and `.webm` export.
4. **Resilient AI Fallback:** When `GEMINI_API_KEY` is configured on the server, `gemini-4-hydrogen` handles multimodal vision perception and commander briefs (with an 8s timeout); if absent or rate-limited, deterministic tool fallbacks keep all 5 agents operational.

---

## 5. Verification, Security & Local Run

- **Tests (`vitest`):** 25 unit & API integration tests covering 3D georeferencing (`MPE <= 10m`), NavIC NMEA parsing, 2015 flood threshold tripping, blocked-road A* routing, RFC-7946 GeoJSON / CSV formula-injection neutralization, CSP/security headers, and Zod payload validation.
- **Security:** `GEMINI_API_KEY` stored strictly in server env vars, 3 MB request body cap (`HTTP 413`), strict Zod validation (`HTTP 400`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and strict `Content-Security-Policy`.

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

*(Copy `.env.example` to `.env` and set `GEMINI_API_KEY` locally for live Gemini calls.)*
