# DRISHTI-EO — Agentic AI Disaster Assessment & Emergency Response

Built for **PromptWars × TechSpark**, aligned with ISRO's Disaster Management Support Programme (DMSP).

## Core Capabilities

- **3D UAV Photogrammetry Georeferencing (`src/core/georef.ts`):** Converts normalized bounding boxes `(u, v)` + UAV GNSS + 3D gimbal orientation (`yaw, pitch, roll`) + pinhole camera intrinsics (`focalLength, sensorSize, k1`) into real-world WGS84 `(lat, lon)` coordinates with live Mean Positional Error (`MPE <= 10m`) verification against Ground Control Points.
- **Multi-Source & Multi-Temporal EO/SAR Inspector:** Compare Pre-Disaster Optical, Post-Disaster Optical, cloud-penetrating SAR flood masks, and Hyperspectral signatures.
- **Edge-Optimized UAV Video Pipeline:** Real-time bounding-box tracking overlay, FPS/delta-keyframe bandwidth telemetry, custom video/photo upload, and annotated `.webm` video recording export.
- **5-Agent Orchestration (`src/server/agents.ts`):**
  1. Perception & EO Interpreter (`@google/genai` `gemini-4-hydrogen` with deterministic fallback)
  2. 3D Georeferencing & Accuracy Verifier
  3. Multi-Temporal SAR Damage Analyst
  4. Spatial Reasoning & Flood-Aware A* Router
  5. Explainable Response Commander
- **GeoJSON & Injection-Safe CSV Exports:** RFC-7946 GeoJSON FeatureCollection and formula-safe CSV exports.

## Local Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run build
npm run dev
```

For production testing:

```bash
npm start
```

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` for live multimodal Gemini Vision analysis (never commit `.env`).
