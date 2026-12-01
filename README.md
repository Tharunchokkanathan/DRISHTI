# DRISHTI-EO

**Agentic AI Disaster Assessment & Emergency Response Workbench**  
*Aligned with ISRO's Disaster Management Support Programme (DMSP)*

DRISHTI-EO unifies multi-temporal Earth Observation imagery (Pre/Post Optical, SAR inundation masks, Hyperspectral indices) with UAV video and NavIC-modeled telemetry. Instead of guessing locations in prose, it runs deterministic 3D pinhole photogrammetry (`MPE <= 10 m`), flood-aware `A*` spatial routing, and an inspectable 5-agent triage pipeline to produce actionable rescue dispatch plans, annotated `.webm` video, and RFC-7946 GeoJSON / formula-safe CSV exports.

---

## Key Capabilities

- **3D UAV Photogrammetry Georeferencing (`src/core/georef.ts`):** Projects normalized pixel bounding boxes `(u, v)` with UAV GNSS, 3D gimbal orientation (`yaw, pitch, roll`), and pinhole camera intrinsics (`focalLengthMm`, `sensorWidthMm`, `sensorHeightMm`, `radialDistortionK1`) to WGS84 `(lat, lon)` coordinates, verified against Chennai Ground Control Points (`MPE <= 10 m`).
- **NavIC (IRNSS) NMEA Telemetry Decoder (`src/core/navic.ts`):** Parses NavIC/GNSS NMEA 0183 sentences (`$GIGGA`, `$GNRMC`, `$GNGSA`) via `nmea-simple` to compute horizontal accuracy bounds (`HDOP`) and positional uncertainty radii.
- **Chennai Benchmark Scenarios (`src/core/scenarios.ts`):** Built-in coastal and urban flood benchmarks covering **Adyar Bridge Corridor**, **Ennore Industrial Creek**, and **Velachery Basin**, alongside custom UAV image/video upload and interactive telemetry overrides.
- **Open-Source Embedded Map & Offline Vector Fallback (`src/client/components/MissionMap.tsx`, `src/core/chennaiVector.ts`):** Uses Leaflet + OpenStreetMap tiles (zero API keys required) backed by a local Chennai vector layer so coastline, rivers, flood zones, and rescue corridors remain visible even offline.
- **Multi-Temporal EO / SAR & Edge Video Labs (`EoCompareLab.tsx`, `VideoEdgeLab.tsx`):** Inspect Pre/Post Optical, cloud-penetrating SAR flood masks, and hyperspectral indices; run client-side edge keyframe filtering with `<canvas>` bounding-box overlays and `.webm` annotated video export.
- **5-Agent Triage Pipeline (`src/server/agents.ts`):**
  1. **Perception & EO Interpreter** (`@google/genai` with clean deterministic fallback when `GEMINI_API_KEY` is absent)
  2. **3D Georeferencing & Accuracy Verifier**
  3. **Multi-Temporal SAR Damage Analyst**
  4. **Spatial Reasoning & Flood-Aware A* Router** (`src/core/spatialRouting.ts`)
  5. **Explainable Response Commander**
- **Standard Geospatial & Tabular Exports (`src/core/exports.ts`):** Generates RFC-7946 GeoJSON `FeatureCollection` and injection-safe CSV downloads.

---

## Architecture Overview

```text
+-----------------------------------------------------------------------+
|  Frontend (Vite + React + TypeScript + Leaflet + HTML <canvas>)       |
|  - Synchronized Map, Georef Lab, EO/SAR Inspector & Edge Video Lab    |
|  - Floating Glassmorphism Dock + Light/Dark Survey Theme (WCAG AA)    |
+-----------------------------------+-----------------------------------+
                                    | HTTPS / JSON (Zod-validated)
                                    v
+-----------------------------------------------------------------------+
|  Backend (Hono on Node.js 22 — Port 8080)                             |
|  - 5-Agent Pipeline (@google/genai + Deterministic Fallback)          |
|  - 3D Pinhole Georeferencing | NavIC NMEA Parser | A* Road Router     |
|  - Security Headers, CSP & 3 MB Payload Guard | GeoJSON / CSV Export  |
|  - Zero External Database (Typed In-Memory Chennai GIS & Telemetry)   |
+-----------------------------------------------------------------------+
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Leaflet, Lucide Icons, HTML5 `<canvas>` |
| **Backend** | Hono (`@hono/node-server`), Zod, `@google/genai`, `nmea-simple` |
| **Testing** | Vitest (unit & Hono API integration tests) |
| **Container** | Multi-stage Alpine `Dockerfile` (`node:22-alpine`, `PORT 8080`) |
| **Database** | None required (self-contained typed Chennai GIS & benchmark state) |

---

## Project Structure

```text
.
├── src/
│   ├── core/                  # Pure deterministic engines (shared core)
│   │   ├── georef.ts          # 3D pinhole photogrammetry & MPE verification
│   │   ├── navic.ts           # NavIC/GNSS NMEA 0183 parser
│   │   ├── spatialRouting.ts  # Flood-aware A* routing & priority ranking
│   │   ├── scenarios.ts       # Adyar, Ennore & Velachery benchmarks + GCPs
│   │   ├── chennaiVector.ts   # Local offline Chennai vector fallback
│   │   ├── exports.ts         # RFC-7946 GeoJSON & formula-safe CSV
│   │   └── types.ts           # Shared TypeScript interfaces
│   ├── server/                # Hono backend & 5-agent orchestrator
│   │   ├── app.ts             # API routes, CSP, security headers & guards
│   │   ├── agents.ts          # 5-agent pipeline (Gemini + fallback)
│   │   ├── validation.ts      # Strict Zod request schemas
│   │   └── index.ts           # Node server entry (PORT 8080)
│   └── client/                # React + Vite tactical workbench UI
│       ├── components/        # MissionMap, GeorefLab, EoCompareLab, VideoEdgeLab, AgentTracePanel, FloatingDock
│       └── styles/            # Design tokens (Light/Dark) & dock styles
├── tests/                     # Vitest test suite (georef, navic, routing, exports, api)
├── public/                    # Static fonts & assets
├── Dockerfile                 # Single-container Cloud Run build (PORT 8080)
├── .env.example               # Environment variable template
└── package.json
```

---

## API Reference

All `/api/*` routes enforce `Zod` input validation, strict Content-Security-Policy and security headers, and a `3 MB` request payload limit.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check and Gemini key status (`geminiConfigured`) |
| `GET` | `/api/scenarios` | Returns the 3 Chennai benchmark scenarios, road graphs, facilities, and GCPs |
| `POST` | `/api/georef/evaluate` | Recomputes 3D georeferencing and GCP `MPE` with custom telemetry overrides |
| `POST` | `/api/navic/parse` | Decodes a NavIC/GNSS NMEA sentence into coordinates, fix quality, and `HDOP` |
| `POST` | `/api/mission/analyze` | Executes the 5-agent triage pipeline with dynamic road-blockage rerouting |
| `POST` | `/api/export/geojson` | Exports georeferenced detections as an RFC-7946 `.geojson` file |
| `POST` | `/api/export/csv` | Exports detections as a formula-injection-safe `.csv` file |

---

## Quick Start (Local Development)

**Prerequisites:** Node.js `>= 22.0.0`

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment (optional):**
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY` in `.env` to enable live multimodal Gemini analysis. If omitted, the 5-agent pipeline runs cleanly using its deterministic fallback mode. **Never commit `.env`.**

3. **Run development servers (Vite + Hono):**
   ```bash
   npm run dev
   ```

4. **Build and run production bundle:**
   ```bash
   npm run build
   npm start
   ```
   The server listens on `http://localhost:8080` by default (`PORT=8080`).

---

## Testing & Verification

Run type checking and the full **Vitest** suite (`tests/georef.test.ts`, `tests/navic.test.ts`, `tests/routing.test.ts`, `tests/exports.test.ts`, `tests/api.test.ts`):

```bash
npm run typecheck
npm test
```

Verified suite coverage includes:
- 3D camera-to-ground projection accuracy (`MPE <= 10 m`) across Ground Control Points
- NavIC NMEA 0183 decoding and invalid-sentence rejection
- Dynamic `A*` rescue route recalculation when road edges are blocked
- RFC-7946 GeoJSON structure and CSV formula-injection neutralization
- Hono API validation, security headers, and `413` oversized payload protection

---

## Deployment (Google Cloud Run)

The included multi-stage `Dockerfile` builds both the Vite frontend and Hono backend into a minimal `node:22-alpine` runtime listening on `PORT=8080`.

```bash
# Build container locally
docker build -t drishti-eo .
docker run -p 8080:8080 -e GEMINI_API_KEY=your_key_here drishti-eo
```

Deploy directly to **Google Cloud Run**:

```bash
gcloud run deploy drishti-eo \
  --source . \
  --port 8080 \
  --allow-unauthenticated
```

*(Optionally pass `--set-env-vars GEMINI_API_KEY=...` or mount it via Cloud Run Secret Manager.)*

---

## Accessibility & Security

- **WCAG AA Compliance:** High-contrast Light (*Tactical Survey Daylight*) and Dark (*Night Reconnaissance EO*) palettes, semantic HTML landmarks, skip-to-content link, keyboard-accessible dock and controls, `aria-live="polite"` agent trace announcements, and `prefers-reduced-motion` support.
- **Security Posture:** Zero hardcoded credentials, strict `Zod` schema validation on every endpoint, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and Content Security Policy headers.
