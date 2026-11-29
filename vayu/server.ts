import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzeAirshift,
  evaluateHomeGuard,
  fetchAirIntelligence,
} from './server/decisionEngine.ts';
import { generateExplainableDecision } from './server/geminiService.ts';
import type {
  AirIntelligenceData,
  AirshiftScenarioConfig,
  HouseholdProfile,
  RoutineActivity,
} from './src/types/vayu.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security headers and explicit CORS allow-list for a separately hosted Netlify UI.
app.disable('x-powered-by');
app.set('trust proxy', 1);
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map((v) => v.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.includes(origin) || allowedOrigins.includes('*'))) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigins.includes('*') ? '*' : origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '64kb' }));

// Lightweight per-process abuse controls. Use a managed gateway/WAF for multi-instance scale.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(limit: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - bucket.count)));
    if (bucket.count > limit) {
      res.status(429).json({ error: 'Too many requests. Please wait before retrying.' });
      return;
    }
    next();
  };
}
app.use('/api', rateLimit(120, 60_000));
app.use('/api/decisions/explain', rateLimit(8, 60_000));

function sanitizeCity(raw: unknown): string {
  if (typeof raw !== 'string') return 'New Delhi';
  const cleaned = raw.replace(/[^a-zA-Z0-9\s,.\-]/g, '').trim().slice(0, 80);
  return cleaned.length > 0 ? cleaned : 'New Delhi';
}

function parseCoordinate(raw: unknown, min: number, max: number, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return fallback;
  return num;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'vayu-decision-engine', timestamp: new Date().toISOString() });
});

// SYSTEM 1: Live Air Intelligence + Environmental Confidence Score
app.get('/api/environment', async (req, res) => {
  try {
    const city = sanitizeCity(req.query.city);
    const lat = parseCoordinate(req.query.lat, -90, 90, 28.6139);
    const lng = parseCoordinate(req.query.lng, -180, 180, 77.209);

    const data = await fetchAirIntelligence(city, lat, lng);
    res.json(data);
  } catch (err) {
    console.error('Error fetching environmental data:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to retrieve live environmental data.',
    });
  }
});

// SYSTEM 2 & 3: Deterministic Personal Exposure & AIRSHIFT Engine
app.post('/api/airshift/analyze', (req, res) => {
  try {
    const { environment, routine, config } = req.body as {
      environment?: AirIntelligenceData;
      routine?: RoutineActivity[];
      config?: AirshiftScenarioConfig;
    };

    if (!environment || !Array.isArray(routine) || routine.length === 0 || routine.length > 12 || !config) {
      res.status(400).json({
        error: 'Valid environment data, routine (1–12 activities), and AIRSHIFT config are required.',
      });
      return;
    }

    const comparison = analyzeAirshift(environment, routine, config);
    res.json(comparison);
  } catch (err) {
    console.error('AIRSHIFT calculation error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to run AIRSHIFT calculations.',
    });
  }
});

// SYSTEM 4: Home Air Guardian Deterministic Evaluator
app.post('/api/home-guard/evaluate', (req, res) => {
  try {
    const { environment, household } = req.body as {
      environment?: AirIntelligenceData;
      household?: HouseholdProfile;
    };

    if (!environment || !household) {
      res.status(400).json({ error: 'Valid environment data and household profile are required.' });
      return;
    }

    const assessment = evaluateHomeGuard(environment, household);
    res.json(assessment);
  } catch (err) {
    console.error('Home Air Guardian error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to evaluate indoor air conditions.',
    });
  }
});

// CENTRAL BRAIN: Gemini Explainable 6-Part Decision Interpreter
app.post('/api/decisions/explain', async (req, res) => {
  try {
    const { mode, userQuestion, environment, routine, airshiftConfig, household } = req.body as {
      mode?: 'routine' | 'airshift' | 'home_guard';
      userQuestion?: string;
      environment?: AirIntelligenceData;
      routine?: RoutineActivity[];
      airshiftConfig?: AirshiftScenarioConfig;
      household?: HouseholdProfile;
    };

    if (!mode || !['routine', 'airshift', 'home_guard'].includes(mode) || !environment) {
      res.status(400).json({ error: 'Valid mode and live environmental data are required.' });
      return;
    }

    const safeQuestion =
      typeof userQuestion === 'string' && userQuestion.trim().length > 0
        ? userQuestion.trim().slice(0, 500)
        : 'Explain the highest-impact decision for my current context.';

    // Always run deterministic backend calculations first — Gemini never invents numbers
    const deterministicAirshift =
      routine && Array.isArray(routine) && routine.length > 0 && routine.length <= 12 && airshiftConfig
        ? analyzeAirshift(environment, routine, airshiftConfig)
        : undefined;

    const deterministicHomeGuard =
      household ? evaluateHomeGuard(environment, household) : undefined;

    const decision = await generateExplainableDecision({
      mode,
      userQuestion: safeQuestion,
      environment,
      airshift: deterministicAirshift,
      homeGuard: deterministicHomeGuard,
    });

    res.json(decision);
  } catch (err: any) {
    console.error('Gemini explainability error:', err);
    const status = typeof err?.status === 'number' ? err.status : 500;
    const message =
      err instanceof Error ? err.message : 'Failed to generate explainable recommendation.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VAYU server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
