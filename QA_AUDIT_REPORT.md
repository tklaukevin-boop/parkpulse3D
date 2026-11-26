# ParkPulse 3D — Phase 5 QA Audit Report

**Date:** 2026-10-27 (Asia/Hong_Kong) · **Auditor:** `@parkpulse-qa-auditor-agent` (executed by chief orchestrator)
**Repo:** `/home/workspace/parkpulse3D` · **Target parity:** `tklaukevin-boop/parkpulse3D` (Express + React 19 + Vite + TS + MapLibre)

## Verdict: **[PASS]**

Typecheck clean, production build clean, 23/23 unit+integration tests green, live-app render verified, standalone export verified. One documented, cosmetic third-party style warning (non-blocking) — see *Findings*.

## 1. Structure parity (checklist #1) — PASS
| Required | Present |
|---|---|
| `server.ts` (Express proxy + Vite + static) | ✔ 62 KB, tsx, `PORT=3000` |
| `package.json` / `tsconfig.json` / `vite.config.ts` / `.env.example` / `metadata.json` / `index.html` | ✔ |
| `public/hk-gov-carparks-catalog.json` · `public/hk-smart-meters-catalog.json` · `scripts/build_gov_carparks.py` | ✔ 977 KB / 1.29 MB catalogs; also `scripts/build_standalone_preview.py` |
| `src/main.tsx` · `src/index.css` · `src/App.tsx` | ✔ App.tsx = live data hub |
| `src/data/hkParkingData.ts` | ✔ 4 400+ lines: 16 carparks, 24 TD CCTV, 3 tunnels, roads, incidents, 19 district presets, trilingual i18n |
| `src/components/` — `HkDigitalTwinMap.tsx` (MapLibre 3D twin, extruded pillars, 3-layer route polylines, `?debugMap` probe) · `ProactiveGpsCopilotPanel.tsx` · `TdCctvSnapshotView.tsx` (3-stage proxy→CDN→TD fallback) · `SetupModal.tsx` · `AboutSubPage.tsx` (+ extra `LayerControlPanel.tsx`, `CctvWall.tsx`, etc.) | ✔ |
| `src/utils/` — `proactiveRouteEngine.ts` · `tdSmartMeterService.ts` · `googleMapsRouteService.ts` · `exportStandaloneHtml.ts` · `routeService.ts` · `occupancyService.ts` | ✔ |

## 2. Express proxy routes & client fetches (checklist #2) — PASS
**Server routes (all live-tested 200):** `/api/carparks` · `/api/meters` · `/api/viewport-facilities?bbox&layers` · `/api/roads` · `/api/tunnels` · `/api/cctv` · `/api/cctv-snapshot/:id?m=&r=` · `/api/incidents` · `/api/simulate-tick` · `/api/routes/calculate` · `/api/ai/copilot` · `/api/export-extras`.
- **Upstream live sources verified:** DATA.GOV.HK HKeMobility (21 403 live meter spots → 7 447 in-HK), TD CCTV snapshots (24 cameras prewarmed), Google Routes API (service-account JWT), public OSRM live routing — no stub endpoints.
- **Client fetch calls verified:** `App.tsx` polls `/api/carparks`, `/api/meters/occupancy`, `/api/viewport-facilities?layers=carparks,cctv,roads,tunnels` (pan-settle), `/api/export-extras`; `TdCctvSnapshotView.tsx` hits `/api/cctv-snapshot/:id` first (3-stage fallback); `googleMapsRouteService.ts` → `/api/routes/calculate` + `/api/ai/copilot`; `ProactiveGpsCopilotPanel.tsx` → `/api/simulate-tick`.
- **Response-shape mismatch found & fixed:** `viewport-facilities` returned CCTV under key `cctv`, client destructured `cameras` → facilities/cameras never hydrated. Client now reads `json.cameras ?? json.cctv`; server also emits `cameras` alias.
- **gzip + `layers` selector** added to the bulk route (42 KB gzipped meters; meters default-omit in viewport refresh).

## 3. Zero dialogs / zero unwired controls (checklist #3) — PASS
- `alert(`/`confirm(`/`prompt(`: **0** (8 regex hits = i18n placeholder text only).
- Stubs: **0** (`TODO/FIXME/not implemented/mock` absent).
- **Unwired found & fixed:** `viewMode` state (`'2d'|'3d'`) had zero setters in the map component — vestigial state removed. All controls wired: layer toggles ×9, corridor filter ×4, street search, language ×3, copilot panel, CCTV wall, About/Setup, export.

## 4. Build / test gates — PASS
- `npx tsc --noEmit` → **exit 0**, 0 errors.
- `npm run build` (Vite 8 / Rolldown) → **exit 0**, `dist/` + catalogs.
- `npm test` (Vitest) → **23/23 passed** across `tests/proactiveRouteEngine.test.ts`, `tests/tdSmartMeterService.test.ts`, `tests/dataAndExport.test.ts`.
- **Live app render verified** in headless Chromium: title `ParkPulse HK · 泊快充 3D`, WebGL canvas mounted, 168 interactive facility/camera/meter cards, trilingual text present.

## 5. Standalone export — PASS
- `scripts/build_standalone_preview.ts` (and `.py`) inlines the 6-dataset snapshot → **`standalone-preview.html` (0.71 MB, single file)** with trilingual offline UI, meter-occupancy recoloring, no live-proxy key leakage, graceful fallback notice when CDN tiles are absent.
- Client-side export wired: `App.tsx` → `generateStandaloneSingleFileHtml()` (full dataset incl. incidents).

## Findings (open, non-blocking)
1. **Cosmetic:** ~21 OpenFreeMap Liberty-style sprite-image warnings (`styleimagemissing`) — 6 POI icons referenced by the third-party style aren't in its sprite. No functional impact; layers, extrusions, facilities, CCTV, routes all render.
2. **Design:** Standalone preview is offline-by-design (inlined data); live CCTV frames/garages/times require the edge server or TD CDN reachability (documented in README).
3. **Ops:** dev port pinned 3000 (`PORT=3000`); WebSocket 24678 collision is harmless (tsx internal).

## Repro commands
```
cd /home/workspace/parkpulse3D
npm install && PORT=3000 npx tsx server.ts &   # or: npm run dev
npm run lint && npm test && npm run build
npx tsx scripts/build_standalone_preview.ts     # → standalone-preview.html
```
