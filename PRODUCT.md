# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Vite + React + TypeScript + Hono + Leaflet + @google/genai + Vitest (single-container Cloud Run Dockerfile on PORT 8080 plus Vercel-ready entry)

## Users

Emergency response commanders, NDMA/SDMA GIS analysts, UAV/drone operators, and disaster relief coordinators triaging floods, cyclones, earthquakes, and coastal hazards.

## Product Purpose

DRISHTI-EO is an Agentic AI Disaster Assessment & Emergency Response Workbench that unifies satellite Earth Observation (before/after Optical, SAR, Hyperspectral) with UAV video/imagery, performs deterministic 3D camera-to-ground georeferencing (`MPE <= 10 m`), runs blocked-road spatial routing, and outputs explainable dispatch plans, annotated UAV video, and GeoJSON/CSV exports.

## Positioning

Unlike single-prompt AI chat wrappers that guess locations and emit prose paragraphs, DRISHTI-EO pairs real 3D pinhole photogrammetry (`GNSS + yaw/pitch/roll + camera intrinsics -> WGS84`) with a transparent 5-agent pipeline (Perception -> Georef Tool -> Multi-Temporal SAR Damage -> A* Road-Access Spatial Reasoning -> Explainable Resource Commander) and a live `<= 10 m` accuracy benchmark.

## Operating Context

Designed for high-stress disaster triage under intermittent connectivity (edge-optimized UAV frame filtering), aligned with ISRO's Disaster Management Support Programme (DMSP) and scored against Code Quality, Security, Efficiency, Testing, Accessibility, and Problem Statement Alignment.

## Capabilities and Constraints

- Multimodal/multisource/multi-temporal inputs: pre/post optical satellite imagery, SAR inundation mask, hyperspectral water/debris index, UAV frames/video + GNSS/orientation/intrinsics telemetry, road network & critical facility GIS.
- Real georeferencing math converting pixel bounding boxes `(u, v)` to WGS84 `(lat, lon)` with benchmarked Mean Positional Error `<= 10 m`.
- 5 specialized AI agents with inspectable reasoning traces; graceful deterministic fallback if `GEMINI_API_KEY` is absent in automated evaluation environments.
- Live client-side edge UAV video detection + `<canvas>` bounding-box overlay + `.webm` annotated video export + RFC-7946 GeoJSON and CSV exports.
- Repo strictly `< 10 MB`, single git branch (`main`), zero hardcoded secrets, full Zod validation and security headers.

## Brand Commitments

- User-confirmed pinned component: Nourish Network (`nn`) floating bottom glassmorphism dock (`floating-glass-dock` skill) with detached circular theme/utility toggle as the primary navigation shell.
- Interface mode: Operate (tactical cartographic clarity over decorative marketing clutter; high-contrast semantic status colors only where meaningful).

## Evidence on Hand

- Built-in deterministic Chennai coastal/urban flood benchmark scenarios (Adyar Bridge Corridor, Ennore Industrial Creek, Velachery Basin) with Ground Control Points (GCPs) to verify georeferencing `MPE <= 10 m`.
- Users may also upload custom UAV frames/videos and override GNSS/orientation/intrinsic parameters interactively.
- No live ISRO satellite API credentials are bundled; multi-temporal EO/SAR/hyperspectral layers use lightweight deterministic canvas/SVG geospatial synthesis alongside user-uploadable imagery.

## Product Principles

1. Verify location before dispatching: every detection carries pixel bounds, projected WGS84 coordinates, and positional uncertainty.
2. Separate sensing from reasoning: show each agent's discrete inputs, deterministic tool calculations, and explainable prioritization rationale.
3. Edge-first resilience: filter keyframes locally and keep the core georeferencing/routing math fast, deterministic, and offline-capable.
4. Accessible under stress: WCAG AA contrast, full keyboard navigation, ARIA live updates, and clean semantic structure.

## Accessibility & Inclusion

WCAG AA contrast (`>= 4.5:1` body, `>= 3:1` large text), semantic HTML landmarks, keyboard-reachable dock and map/lab controls, `aria-live="polite"` agent pipeline announcements, and `prefers-reduced-motion` support.
