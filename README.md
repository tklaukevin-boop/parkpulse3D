# ParkPulse 3D — Hong Kong Digital Twin

Full-stack Express + React + Vite + TypeScript application for Hong Kong real-time parking, EV charging, curbside smart meters, CCTV snapshots, traffic incidents, and proactive route scoring.

## Stack

- Express edge/API proxy (`server.ts`)
- React + Vite + TypeScript (`src/`)
- MapLibre GL JS 3D digital twin map
- Tailwind CSS v4 via `@tailwindcss/vite`
- DATA.GOV.HK / Transport Department open-data catalogs in `public/`
- OpenRouter server-side AI co-pilot endpoint
- Google Routes API v2 server-side proxy with OSRM/TD hybrid fallback

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

The Express server starts on `PORT` (default `3000`) and serves the Vite app in development.

## Production build

```bash
npm run build
NODE_ENV=production npm start
```

## Standalone preview

```bash
npm run standalone
```

This writes `parkpulse3d-standalone.html` in the project root.

## Key API routes

- `GET /api/viewport-facilities`
- `GET /api/carparks`
- `GET /api/meters/catalog`
- `GET /api/meters/occupancy`
- `GET /api/meters/:id`
- `GET /api/meters`
- `GET /api/roads`
- `GET /api/tunnels`
- `GET /api/cctv`
- `GET /api/cctv-snapshot/:id`
- `GET /api/incidents`
- `POST /api/simulate-tick`
- `POST /api/routes/calculate`
- `POST /api/ai/copilot`

## Environment

See `.env.example`. `OPENROUTER_API_KEY` powers `/api/ai/copilot`; `GOOGLE_MAPS_API_KEY` is optional and enables Google Routes API v2 through `/api/routes/calculate`.
