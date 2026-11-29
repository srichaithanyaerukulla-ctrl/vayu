import {
  analyzeAirshift,
  evaluateHomeGuard,
  fetchAirIntelligence,
} from '../../server/decisionEngine.ts';
import { generateExplainableDecision } from '../../server/geminiService.ts';
import type {
  AirIntelligenceData,
  AirshiftScenarioConfig,
  HouseholdProfile,
  RoutineActivity,
} from '../../src/types/vayu.ts';

const json = (data: unknown, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

function sanitizeCity(raw: unknown): string {
  if (typeof raw !== 'string') return 'New Delhi';
  const cleaned = raw.replace(/[^a-zA-Z0-9\s,.\-]/g, '').trim().slice(0, 80);
  return cleaned || 'New Delhi';
}
function parseCoordinate(raw: string | null, min: number, max: number, fallback: number): number {
  if (raw === null) return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num >= min && num <= max ? num : fallback;
}
async function readBody(request: Request): Promise<any> {
  try { return await request.json(); }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

export default async (request: Request) => {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  try {
    if (request.method === 'GET' && path === '/api/health') {
      return json({ ok: true, service: 'vayu-netlify-functions', timestamp: new Date().toISOString() });
    }

    if (request.method === 'GET' && path === '/api/environment') {
      const city = sanitizeCity(url.searchParams.get('city'));
      const lat = parseCoordinate(url.searchParams.get('lat'), -90, 90, 28.6139);
      const lng = parseCoordinate(url.searchParams.get('lng'), -180, 180, 77.209);
      const data = await fetchAirIntelligence(city, lat, lng);
      return json(data);
    }

    if (request.method === 'POST' && path === '/api/airshift/analyze') {
      const body = await readBody(request) as {
        environment?: AirIntelligenceData; routine?: RoutineActivity[]; config?: AirshiftScenarioConfig;
      };
      const { environment, routine, config } = body;
      if (!environment || !Array.isArray(routine) || routine.length < 1 || routine.length > 12 || !config) {
        return json({ error: 'Valid environment data, routine (1–12 activities), and AIRSHIFT config are required.' }, 400);
      }
      return json(analyzeAirshift(environment, routine, config));
    }

    if (request.method === 'POST' && path === '/api/home-guard/evaluate') {
      const body = await readBody(request) as { environment?: AirIntelligenceData; household?: HouseholdProfile };
      if (!body.environment || !body.household) {
        return json({ error: 'Valid environment data and household profile are required.' }, 400);
      }
      return json(evaluateHomeGuard(body.environment, body.household));
    }

    if (request.method === 'POST' && path === '/api/decisions/explain') {
      const body = await readBody(request) as {
        mode?: 'routine' | 'airshift' | 'home_guard'; userQuestion?: string;
        environment?: AirIntelligenceData; routine?: RoutineActivity[];
        airshiftConfig?: AirshiftScenarioConfig; household?: HouseholdProfile;
      };
      const { mode, environment, routine, airshiftConfig, household } = body;
      if (!mode || !['routine', 'airshift', 'home_guard'].includes(mode) || !environment) {
        return json({ error: 'Valid mode and live environmental data are required.' }, 400);
      }
      const userQuestion = typeof body.userQuestion === 'string' && body.userQuestion.trim()
        ? body.userQuestion.trim().slice(0, 500)
        : 'Explain the highest-impact decision for my current context.';
      const airshift = routine && Array.isArray(routine) && routine.length > 0 && routine.length <= 12 && airshiftConfig
        ? analyzeAirshift(environment, routine, airshiftConfig) : undefined;
      const homeGuard = household ? evaluateHomeGuard(environment, household) : undefined;
      const decision = await generateExplainableDecision({ mode, userQuestion, environment, airshift, homeGuard });
      return json(decision);
    }

    return json({ error: `API route not found: ${request.method} ${path}` }, 404);
  } catch (error: any) {
    console.error('VAYU function error:', error);
    const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 502;
    return json({ error: error instanceof Error ? error.message : 'VAYU API request failed.' }, status);
  }
};

// Explicit API paths avoid relying on SPA fallback rewrites or wildcard
// routing behavior. All routes are served by this single function.
export const config = {
  path: [
    '/api/health',
    '/api/environment',
    '/api/airshift/analyze',
    '/api/home-guard/evaluate',
    '/api/decisions/explain',
  ],
};
