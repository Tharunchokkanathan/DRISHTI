# Design System — DRISHTI-EO

<!-- seed:5cfd91ad254e47ea -->

## Mode

Operate (Tactical Earth Observation & Emergency Response Workbench)

## Visual World

**ISRO Cartographic Survey & Dispatch Board** — grounded operational clarity with survey-grade hairline division, live spatial cross-highlighting between map/UAV/dispatch, and the user-pinned Nourish Network (`nn`) floating bottom glassmorphism dock (`floating-glass-dock` skill).

## Palette

### Light Mode (Default — Tactical Survey Daylight)
- `--bg-ground`: `#EEF3F6` (Cartographic Ice Slate)
- `--bg-surface`: `#FFFFFF` (Crisp Survey Sheet)
- `--bg-elevated`: `#E3EBF0` (Inset Field Plate)
- `--ink-primary`: `#131C24` (Iron Carbon, contrast > 12:1)
- `--ink-secondary`: `#435362` (Survey Slate, contrast > 6.5:1)
- `--rule-hairline`: `rgba(19, 28, 36, 0.14)`

### Dark Mode (`[data-theme='dark']` — Night Reconnaissance EO)
- `--bg-ground`: `#0B1216` (Maritime Charcoal)
- `--bg-surface`: `#111A20` (Tactical Slate)
- `--bg-elevated`: `#18242C` (Sensor Plate)
- `--ink-primary`: `#EDF2F7` (Crisp Off-White, contrast > 13:1)
- `--ink-secondary`: `#9FB0BF` (Survey Fog, contrast > 6.2:1)
- `--rule-hairline`: `rgba(237, 242, 247, 0.14)`

### Semantic Status Tokens (Meaning-Only)
- `--status-verified`: `#0D7366` (Survey Teal — accessible route / `MPE <= 10m` PASS)
- `--status-degraded`: `#B45309` (Signal Amber — SAR flood zone / partial blockage)
- `--status-critical`: `#C81E1E` (Vermilion — trapped people / collapsed bridge / P1 alert)
- `--status-spectral`: `#3730A3` (Spectral Indigo — hyperspectral contamination index)

## Typography

- **UI & Headings:** `"IBM Plex Sans", system-ui, sans-serif` (distinct from overused Inter/Roboto/Space Grotesk; clear hierarchy from `1.5rem` semibold shell headers to `0.875rem` operational prose).
- **Coordinates & Telemetry Only:** `"IBM Plex Mono", ui-monospace, monospace` with `font-variant-numeric: tabular-nums` — reserved strictly for WGS84 coordinates, metre errors, bounding boxes, timestamps, and GeoJSON payloads.

## Navigation Shell (User-Pinned)

- Primary navigation uses the Nourish Network (`nn`) floating bottom glassmorphism dock (`.bottom-nav`, `.bottom-dock-wrapper`, `.bottom-nav-container` + detached circular `.dock-theme-btn`) defined in `.agent/skills/floating-glass-dock/`.
- Top header stays minimal and single-row: brand title, active scenario selector, `Gemini / Deterministic` status pill, and primary `Run 5-Agent Triage` action button.

## Signature Interaction

- **Synchronized Spatial Highlight & Live Rerank:** Selecting any detected object or priority zone locks focus across the Leaflet map pin, the UAV/EO bounding box overlay, and the 5-Agent Reasoning Rail simultaneously. Toggling any road blockage dynamically reranks priority queues and recalculates accessible rescue routes in place.
