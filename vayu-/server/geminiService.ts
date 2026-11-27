import { GoogleGenAI, Type } from '@google/genai';
import type {
  AirIntelligenceData,
  AirshiftComparison,
  ExplainableDecision,
  HomeGuardAssessment,
} from '../src/types/vayu.ts';

const MODEL_NAME = 'gemini-2.0-flash';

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
    },
  });
}

export async function generateExplainableDecision(params: {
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
