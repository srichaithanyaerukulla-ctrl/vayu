import { GoogleGenAI, Type } from '@google/genai';
import type {
  AirIntelligenceData,
  AirshiftComparison,
  ExplainableDecision,
  HomeGuardAssessment,
} from '../src/types/vayu.ts';

const MODEL_NAME = 'gemini-3.8-flash';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
      // Make exactly one Gemini request. The SDK rejects deadlines below 10 seconds.
      // A 12-second timeout stays within Netlify's function window; failures use local fallback.
      timeout: 12000,
      retryOptions: { attempts: 1 },
    },
  });
}

async function callGeminiDecision(params: {
  mode: 'routine' | 'airshift' | 'home_guard';
  userQuestion: string;
  environment: AirIntelligenceData;
  airshift?: AirshiftComparison;
  homeGuard?: HomeGuardAssessment;
}): Promise<ExplainableDecision> {
  const ai = getGeminiClient();

  const systemInstruction = `You are VAYU's Environmental Decision Intelligence Interpreter.
CRITICAL RULES:
1. NEVER invent or fabricate pollutant readings, clean time windows, or numerical savings. Use ONLY the verified deterministic calculations and environmental data provided in the structured JSON context.
2. ALWAYS keep Personal Exposure (inhaled PM2.5 dose / µg) and Environmental Impact (avoided CO2e / NOx transport emissions) STRICTLY SEPARATE. Never blend them into one combined score.
3. Respect user constraints literally (for example, if the user asks not to change college or office timings, keep those timings intact and focus on commute, exercise timing, or indoor steps).
4. Be scientifically honest about data reliability, grid distance, and assumptions. Remind users when closing windows alone does not fix indoor sources.
5. Keep every section concise, direct, human, and grounded — zero marketing fluff, zero generic pollution checklists.`;

  const structuredContext = {
    mode: params.mode,
    userQuestion: params.userQuestion,
    location: {
      city: params.environment.city,
      aqi: params.environment.aqi,
      status: params.environment.status,
      dominantPollutant: params.environment.dominantPollutant,
      currentPollutants: params.environment.current,
      weather: params.environment.weather,
      cleanestForecastWindow: params.environment.cleanestWindow,
      peakForecastWindow: params.environment.peakWindow,
      confidence: params.environment.confidence,
    },
    deterministicAirshift: params.airshift ?? null,
    deterministicHomeGuard: params.homeGuard ?? null,
  };

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Analyze this verified environmental decision context and answer the user's request with a transparent 6-part explainable decision.\n\nUSER QUESTION:\n${params.userQuestion}\n\nVERIFIED BACKEND CONTEXT (JSON):\n${JSON.stringify(structuredContext, null, 2)}`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          whatIsHappening: {
            type: Type.STRING,
            description: '1. Clear grounded explanation of what is happening right now based on actual AQI, pollutants, weather, and schedule overlap.',
          },
          whatToDo: {
            type: Type.STRING,
            description: '2. Concrete, constraint-respecting action plan tailored to the user.',
          },
          whyRecommended: {
            type: Type.STRING,
            description: '3. Scientific and schedule-based rationale referencing the actual forecast windows and micro-environment exposure factors.',
          },
          expectedBenefitPersonal: {
            type: Type.STRING,
            description: '4a. Quantified personal exposure benefit (µg inhaled PM2.5 / indoor PM2.5 reduction) strictly from backend data.',
          },
          expectedBenefitEnvironmental: {
            type: Type.STRING,
            description: '4b. Quantified environmental impact (g/kg CO2e or NOx avoided) strictly separate from personal exposure.',
          },
          assumptionsUsed: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '5. Concise list of key assumptions behind the estimates (3-4 bullet strings).',
          },
          dataReliability: {
            type: Type.STRING,
            description: '6. Honest assessment of underlying data source, timestamp, distance, completeness, and street-level caveats.',
          },
        },
        required: [
          'whatIsHappening',
          'whatToDo',
          'whyRecommended',
          'expectedBenefitPersonal',
          'expectedBenefitEnvironmental',
          'assumptionsUsed',
          'dataReliability',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty decision response.');
  }

  const parsed = JSON.parse(rawText) as Omit<ExplainableDecision, 'generatedAt' | 'modelUsed'>;
  return {
    ...parsed,
    assumptionsUsed: Array.isArray(parsed.assumptionsUsed) ? parsed.assumptionsUsed.slice(0, 6) : [],
    generatedAt: new Date().toISOString(),
    modelUsed: MODEL_NAME,
  };
}


function formatAqi(environment: AirIntelligenceData): string {
  const category = environment.cpcbCategory ?? environment.status ?? 'Unavailable';
  const value = environment.cpcbAqi ?? environment.aqi;
  return Number.isFinite(value) ? `${value} (${category})` : `Unavailable (${category})`;
}

function deterministicDecision(params: {
  mode: 'routine' | 'airshift' | 'home_guard';
  userQuestion: string;
  environment: AirIntelligenceData;
  airshift?: AirshiftComparison;
  homeGuard?: HomeGuardAssessment;
}, reason: string): ExplainableDecision {
  const { environment, mode, airshift, homeGuard } = params;
  const aqi = formatAqi(environment);
  const pm25 = environment.current.pm25;
  const pm25Text = pm25 === null || pm25 === undefined ? 'not available' : `${pm25} µg/m³`;
  const category = environment.cpcbCategory ?? environment.status;
  const severe = ['Poor', 'Very Poor', 'Severe'].includes(category);
  const moderate = category === 'Moderate';
  const headline = environment.priorityHeadline || 'Use the latest available air-quality reading to guide outdoor activity.';
  const detail = environment.priorityDetail || 'Avoid assuming that a city-level grid reading represents street-level conditions.';

  let whatToDo = 'Keep routine outdoor activity proportionate to the current reading. Avoid prolonged exertion beside busy roads, and reassess when the next forecast window is available.';
  let whyRecommended = `The reported AQI is ${aqi}; current PM2.5 is ${pm25Text}. ${detail}`;
  let personal = 'No quantified personal-exposure benefit is available from the supplied calculations. Do not interpret this as zero benefit.';
  let environmental = 'No quantified transport-emissions benefit is available from the supplied calculations. No emissions reduction is assumed.';

  if (severe) {
    whatToDo = 'Reduce non-essential outdoor time, move vigorous exercise indoors, and choose a lower-exposure commute where practical. If outdoors, use a well-fitted N95 respirator. Reduce indoor particle sources and use effective filtration if available.';
  } else if (moderate) {
    whatToDo = 'Keep essential activities, but shift prolonged or vigorous outdoor activity toward the cleaner forecast window when practical. Prefer routes away from heavy traffic.';
  }

  if (mode === 'airshift' && airshift) {
    const p = airshift.personalExposure;
    const e = airshift.environmentalImpact;
    whatToDo = `${airshift.personalExposure.summary} ${airshift.environmentalImpact.summary} Keep fixed work or study timings unchanged when the scenario specifies that constraint.`;
    personal = `Baseline estimated daily inhaled PM2.5 dose: ${p.baselineDailyDoseUg.toFixed(2)} µg; alternative: ${p.alternativeDailyDoseUg.toFixed(2)} µg; estimated difference: ${p.doseDeltaUg.toFixed(2)} µg (${p.reductionPct.toFixed(1)}%). This is a modelled scenario estimate, not a measured health outcome.`;
    environmental = `Estimated CO₂e avoided: ${e.co2AvoidedGramsPerDay.toFixed(1)} g/day (${e.co2AvoidedKgPerMonth.toFixed(3)} kg/month); estimated NOx avoided: ${e.noxAvoidedMgPerDay.toFixed(1)} mg/day. These are transport-impact estimates and are separate from personal exposure.`;
    whyRecommended = `${whyRecommended} AIRSHIFT's deterministic comparison reports: ${p.summary} ${e.summary}`;
  }

  if (mode === 'home_guard' && homeGuard) {
    const actions = homeGuard.actions ?? [];
    if (actions.length) {
      whatToDo = actions.slice(0, 3).map((a, i) => `${i + 1}. ${a.title}: ${a.detail}`).join(' ');
    }
    whyRecommended = `${whyRecommended} Home Guard's deterministic assessment identifies ${homeGuard.verdictTitle} based on the supplied household profile and environmental context.`;
    personal = 'Home Guard does not calculate an individual inhaled-dose reduction in this assessment. No numerical personal benefit is claimed.';
  }

  return {
    whatIsHappening: `${environment.city}: ${headline} Current reported AQI: ${aqi}. Dominant pollutant: ${environment.dominantPollutant || 'not identified'}. Current PM2.5: ${pm25Text}.`,
    whatToDo,
    whyRecommended,
    expectedBenefitPersonal: personal,
    expectedBenefitEnvironmental: environmental,
    assumptionsUsed: [
      'This fallback uses only the environmental data and deterministic scenario calculations supplied by VAYU.',
      'Grid-level environmental data may not represent conditions at the exact street or building.',
      'Modelled exposure and emissions estimates are scenario comparisons, not direct measurements or guaranteed outcomes.',
    ],
    dataReliability: `${environment.provenance?.source ?? 'Environmental source not specified'}; ${environment.provenance?.readingType ?? 'reading type unavailable'}. ${environment.provenance?.honestyNote ?? 'Check the observation timestamp and grid distance before treating this as street-level data.'} Gemini explanation is temporarily unavailable (${reason}); this result was generated by VAYU's deterministic fallback.`,
    generatedAt: new Date().toISOString(),
    modelUsed: 'VAYU deterministic fallback (Gemini temporarily unavailable)',
    fallbackNotice: `Gemini did not provide an explanation for this request. VAYU generated this result from its deterministic calculations. No automatic retry was performed. ${reason}`,
  };
}

function getStatusCode(error: any): number | undefined {
  const candidates = [error?.status, error?.statusCode, error?.code, error?.error?.code, error?.response?.status];
  for (const value of candidates) {
    const n = Number(value);
    if (Number.isFinite(n) && n >= 400 && n <= 599) return n;
  }
  const message = String(error?.message ?? '');
  const match = message.match(/\b(429|500|502|503|504)\b/);
  return match ? Number(match[1]) : undefined;
}

export async function generateExplainableDecision(params: {
  mode: 'routine' | 'airshift' | 'home_guard';
  userQuestion: string;
  environment: AirIntelligenceData;
  airshift?: AirshiftComparison;
  homeGuard?: HomeGuardAssessment;
}): Promise<ExplainableDecision> {
  // Exactly one Gemini request. No automatic retry or backoff.
  try {
    return await callGeminiDecision(params);
  } catch (error: any) {
    const status = getStatusCode(error);
    const reason = status ? `HTTP ${status}: ${String(error?.message ?? 'model error').slice(0, 180)}`
      : String(error?.message ?? 'model error').slice(0, 180);
    console.warn('Gemini explanation unavailable; returning deterministic VAYU fallback:', reason);
    return deterministicDecision(params, reason);
  }
}
