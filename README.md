# VAYU — Environmental Decision Intelligence Platform

> **Every breath has a context. Every decision has an impact.**

VAYU is a competition-ready environmental intelligence platform built for PromptWars Virtual Challenge 06. It transforms raw atmospheric data into personalised, defensible decisions — not generic pollution charts.

---

## What VAYU Does

VAYU is not an AQI dashboard. It is a **decision engine** that answers the question most pollution apps never ask: *"Given what I know about the air right now, what should I actually do differently today?"*

Five interconnected intelligence systems work together:

| System | What It Does |
|--------|-------------|
| **Air Intelligence** | Retrieves real-time PM2.5, PM10, NO₂, CO, O₃, SO₂ and weather from Open-Meteo CAMS. Computes CPCB AQI (Indian official) and US EPA AQI strictly separately. Reports actual grid coordinates and data completeness honestly. |
| **Your Day** | Maps your daily schedule against the real hourly PM2.5 forecast curve. Spots where your highest exposure overlaps occur before you step out. |
| **AIRSHIFT** _(Signature Feature)_ | Compares your current routine against commute, timing, and indoor alternatives. Calculates personal inhaled PM2.5 dose and avoided transport CO₂e/NOₓ emissions **strictly separately** — never blended. |
| **Home Air Guardian** | Answers "Should I open my windows now?" using outdoor PM2.5, wind, your household indoor sources, and best ventilation windows. |
| **Community Air Network** | Privacy-conscious crowd-sourced local pollution reporting with corroboration and anonymous identifiers. |

---

## Technical Architecture

```
┌─────────────────────────────────────────────────┐
│                 React Frontend (Vite)            │
│  Overview · Your Day · AirShift · Home · Community │
└──────────────────┬──────────────────────────────┘
                   │ REST API
┌──────────────────▼──────────────────────────────┐
│          Express TypeScript Backend              │
│                                                  │
│  /api/environment        → fetchAirIntelligence  │
│  /api/airshift/analyze   → analyzeAirshift       │
│  /api/home-guard/evaluate→ evaluateHomeGuard     │
│  /api/decisions/explain  → generateExplainableDecision │
└───────────┬─────────────────────┬───────────────┘
            │                     │
   Open-Meteo CAMS          Gemini 2.0 Flash
   (real environmental      (6-part explainable
    data, no fabrication)    decision interpreter)
```

**Key design decision:** The backend runs all deterministic calculations first. Gemini only interprets verified numbers — it never invents environmental readings.

---

## Environmental Data Standards

### Indian CPCB AQI (Primary for Indian Cities)
- Computed using CPCB National Air Quality Index 2014 official breakpoints
- Sub-index calculated for PM2.5, PM10, NO₂, SO₂, O₃, CO individually
- Overall CPCB AQI = maximum sub-index (reported only when ≥3 sub-indices available)
- Six categories: Good / Satisfactory / Moderate / Poor / Very Poor / Severe

### US EPA AQI (Clearly Labelled Separately)
- Sourced directly from Open-Meteo CAMS `us_aqi` field
- Never presented as CPCB AQI

### Data Honesty
- Missing pollutant readings are shown as `—`, never substituted
- Grid coordinates returned from API are used to calculate actual distance
- Observation timestamp from API is used for past/future classification
- Data provenance (grid lat/lng, resolution, channel count) is transparently displayed

---

## AIRSHIFT Calculation Methodology

Personal exposure is calculated as:

```
Inhaled Dose (µg) = Effective PM2.5 (µg/m³) × Ventilation Rate (m³/h) × Duration (h)
```

**Ventilation rates** (physiological exertion, literature-cited):
- Rest: 0.48 m³/h · Light: 0.85 m³/h · Moderate: 1.85 m³/h · Vigorous: 2.95 m³/h

**Micro-environment multipliers** (WHO IAQ Guidelines; Dhillon et al. 2020):
- Two-wheeler: 1.35× · Auto-rickshaw: 1.25× · Cycling/walking: 1.15×
- Shared bus: 0.82× · Closed car: 0.65× · AC metro: 0.45×
- Indoor natural ventilation: 0.68× · Exhaust + dust control: 0.50× · HEPA: 0.24×

**Transport emissions** (IEA/TERI India urban transport):
- Solo car: 171 g CO₂e/km · Two-wheeler: 72 g · Metro: 24 g · Walking: 0 g

Personal exposure (µg inhaled PM2.5) and transport emissions (g CO₂e) are **always displayed separately** — they are physically different quantities and are never combined.

---

## Setup & Development

### Prerequisites
- Node.js ≥ 20
- A Gemini API key from [Google AI Studio](https://aistudio.google.com)

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env` file based on `.env.example`. For shared Community participation, also enable Firebase Anonymous Authentication and publish the included Firestore rules as described in `NETLIFY_DEPLOY_NOTES.md`:

```bash
GEMINI_API_KEY=your_key_here
# Community mapping uses OpenStreetMap; no map key required.
```

### Development Server

```bash
npm run dev
```

This starts the Express backend (which proxies Vite in dev mode) on port 3000.

### Production Build

```bash
npm run build
```

This:
1. Builds the Vite frontend → `dist/`
2. Bundles the Express server → `dist/server.mjs`

### Start Production

```bash
npm start
```

---

## Deployment (Google Cloud Run)

The app includes a `Dockerfile` for Cloud Run deployment:

```bash
gcloud run deploy vayu \
  --source . \
  --region us-central1 \
  --set-env-vars GEMINI_API_KEY=your_key \
  --allow-unauthenticated
```

The server automatically listens on the `PORT` environment variable (Cloud Run injects `8080`).

---

## Firebase Integration

VAYU uses Firebase for:
- **Google Sign-In** (Firebase Auth)
- **Saved AIRSHIFT scenarios** (Firestore — per-user)
- **Community Air Network reports** (Firestore — public)

Configuration is supplied through `VITE_FIREBASE_*` environment variables (see `.env.example`). In Netlify, add these variables under Site configuration → Environment variables. Without them, the frontend build still succeeds, but Google Sign-In and Firestore features remain disabled. Security rules are in `firestore.rules`.

---

## Competition Context

Built for **PromptWars Virtual Challenge 06** (deadline: November 29, 2026).

The core philosophy: a judge viewing 100+ submissions should see this and think *"this is a product that should actually exist"* — because it solves a real, specific problem (what should I do differently today, given the air?) with real data, real calculations, and real AI interpretation.

---

## Data Sources & Citations

| Source | What We Use |
|--------|-------------|
| Open-Meteo Air Quality API | Real-time + 24h forecast: PM2.5, PM10, NO₂, CO, O₃, SO₂, US AQI |
| Open-Meteo Weather API | Temperature, humidity, wind speed, weather code |
| CPCB National AQI 2014 | Official Indian AQI breakpoints and sub-index methodology |
| WHO Indoor Air Quality Guidelines 2010 | Ventilation rates and exposure multipliers |
| IEA / TERI India Transport | CO₂e emission factors per passenger-km |
| Dhillon et al. 2020 | Indian urban micro-environment PM2.5 exposure factors |
| Google Gemini 2.0 Flash | 6-part explainable decision interpretation |

---

## License

Apache 2.0


## Netlify-only deployment (no separate backend)
This archive includes `netlify/functions/api.ts`, which implements all `/api/*` endpoints as Netlify Functions. Use `npm run build` and publish `dist`; set `GEMINI_API_KEY` as a server-side Netlify environment variable if you want Gemini explanations. No API base URL or separate backend host is needed; API requests use same-origin `/api/...` paths. See `NETLIFY_DEPLOY_NOTES.md`.
