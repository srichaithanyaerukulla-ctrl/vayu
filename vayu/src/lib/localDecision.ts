import type {
  AirIntelligenceData,
  AirshiftComparison,
  ExplainableDecision,
  HomeGuardAssessment,
  RoutineActivity,
} from '../types/vayu';

export type DecisionMode = 'routine' | 'airshift' | 'home_guard';

export interface LocalDecisionInput {
  mode: DecisionMode;
  userQuestion: string;
  environment: AirIntelligenceData;
  routine?: RoutineActivity[];
  airshift?: AirshiftComparison | null;
  homeGuard?: HomeGuardAssessment | null;
  reason?: string;
}

function numberText(value: number | null | undefined, digits = 2): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toFixed(digits)
    : 'not available';
}

/**
 * Browser-side deterministic decision explanation.
 * This intentionally does not call Gemini or invent missing measurements.
 * It is used only when the API/function response cannot be consumed.
 */
export function buildLocalDecision(input: LocalDecisionInput): ExplainableDecision {
  const { mode, environment, userQuestion } = input;
  const category = environment.cpcbCategory ?? environment.status ?? 'Unavailable';
  const aqiValue = environment.cpcbAqi ?? environment.aqi ?? environment.usAqi;
  const aqiText = typeof aqiValue === 'number' && Number.isFinite(aqiValue)
    ? `${aqiValue} (${category})`
    : `Unavailable (${category})`;
  const pm25 = environment.current?.pm25;
  const pm25Text = pm25 === null || pm25 === undefined ? 'not available' : `${numberText(pm25, 1)} µg/m³`;
  const dominant = environment.dominantPollutant || 'not identified';
  const city = environment.city || 'Selected location';
  const cleanWindow = environment.cleanestWindow?.label || 'no reliable clean-air forecast window is available';
  const peakWindow = environment.peakWindow?.label || 'no reliable peak-pollution forecast window is available';
  const isHigh = ['Poor', 'Very Poor', 'Severe'].includes(String(category));
  const isModerate = category === 'Moderate';

  let whatToDo = 'Keep outdoor activity proportionate to the latest available reading. Avoid prolonged exertion beside busy roads, and reassess when the next forecast is available.';
  if (isHigh) {
    whatToDo = 'Reduce non-essential outdoor time, move vigorous exercise indoors, and choose a lower-exposure commute where practical. When outdoor exposure cannot be avoided, consider a well-fitted N95 respirator. Reduce indoor particle sources and use effective filtration if available.';
  } else if (isModerate) {
    whatToDo = 'Keep essential activities, but place flexible or vigorous outdoor activity in the cleaner forecast window where practical. Prefer routes away from heavy traffic.';
  }

  let whyRecommended = `The reported AQI is ${aqiText}; current PM2.5 is ${pm25Text}. The dominant reported pollutant is ${dominant}. The available cleaner forecast window is ${cleanWindow}; the higher-pollution window is ${peakWindow}.`;
  let expectedBenefitPersonal = 'No quantified personal-exposure benefit is available for this analysis. No numerical reduction is claimed.';
  let expectedBenefitEnvironmental = 'No quantified transport-emissions benefit is available for this analysis. No emissions reduction is claimed.';

  if (mode === 'routine') {
    const exposed = (input.routine ?? []).filter((item) => item.location === 'outdoor' || item.location === 'commute');
    const longest = [...exposed].sort((a, b) => (b.endHour - b.startHour) - (a.endHour - a.startHour))[0];
    const routineNote = longest
      ? `The longest listed outdoor or commute block is “${longest.label}” (${Math.max(0, longest.endHour - longest.startHour)} hour(s)). Prioritize reducing exposure during that block.`
      : 'The supplied routine has no outdoor or commute activity block identified.';
    whatToDo = `${whatToDo} Keep fixed work or study commitments intact; adjust flexible outdoor activities first. ${routineNote}`;
    whyRecommended = `${whyRecommended} The recommendation uses the supplied routine and the forecast windows; it does not assume that a city-grid reading is an exact street-level measurement.`;
  }

  if (mode === 'airshift') {
    const comparison = input.airshift;
    if (comparison) {
      const p = comparison.personalExposure;
      const e = comparison.environmentalImpact;
      whatToDo = `${p.summary} ${e.summary} Keep fixed work or study timings unchanged where the scenario requires it.`;
      expectedBenefitPersonal = `Modelled daily inhaled PM2.5 dose: ${numberText(p.baselineDailyDoseUg)} µg baseline and ${numberText(p.alternativeDailyDoseUg)} µg alternative; modelled difference ${numberText(p.doseDeltaUg)} µg (${numberText(p.reductionPct, 1)}%). This is a scenario estimate, not a measured health outcome.`;
      expectedBenefitEnvironmental = `Modelled transport impact: ${numberText(e.co2AvoidedGramsPerDay, 1)} g CO₂e avoided per day (${numberText(e.co2AvoidedKgPerMonth, 3)} kg/month) and ${numberText(e.noxAvoidedMgPerDay, 1)} mg NOx per day. These estimates are separate from personal exposure.`;
      whyRecommended = `${whyRecommended} AIRSHIFT comparison: ${p.summary} ${e.summary}`;
    } else {
      whatToDo = `${whatToDo} AIRSHIFT comparison values are not available in this browser session, so review the scenario calculations before making a numerical comparison.`;
      whyRecommended = `${whyRecommended} The AIRSHIFT calculation service did not provide a scenario result; no exposure or emissions savings have been inferred.`;
    }
  }

  if (mode === 'home_guard') {
    const assessment = input.homeGuard;
    if (assessment) {
      const actions = assessment.actions ?? [];
      if (actions.length) {
        whatToDo = actions.slice(0, 3).map((action, index) => `${index + 1}. ${action.title}: ${action.detail}`).join(' ');
      }
      whyRecommended = `${whyRecommended} Home Guard's deterministic household assessment is: ${assessment.verdictTitle}. ${assessment.verdictSummary}`;
      expectedBenefitPersonal = 'Home Guard does not calculate an individual inhaled-dose reduction in this assessment. No numerical personal benefit is claimed.';
    } else {
      whatToDo = `${whatToDo} Control indoor particle sources such as cooking smoke; use the exhaust fan when cooking and ventilate during a verified cleaner outdoor window. Do not assume closed windows alone remove indoor pollution.`;
      whyRecommended = `${whyRecommended} A Home Guard household assessment was not available, so this is general guidance from the supplied outdoor reading rather than a household-specific verdict.`;
    }
  }

  const provenance = environment.provenance;
  const reliabilityParts = [
    provenance?.source || 'Environmental source not specified',
    provenance?.readingType || 'reading type unavailable',
    provenance?.observationTimestamp ? `observation ${provenance.observationTimestamp}` : 'observation timestamp unavailable',
    typeof provenance?.distanceToGridKm === 'number' && Number.isFinite(provenance.distanceToGridKm)
      ? `nearest grid ${provenance.distanceToGridKm.toFixed(1)} km away`
      : 'grid distance unavailable',
    provenance?.honestyNote || 'Grid-level data may not represent the exact street or building.',
  ];
  const fallbackReason = input.reason || 'The explainability API did not return a usable JSON decision.';

  return {
    whatIsHappening: `${city}: ${environment.priorityHeadline || 'Use the latest reported air-quality reading to guide outdoor activity.'} Current reported AQI: ${aqiText}. Dominant pollutant: ${dominant}. Current PM2.5: ${pm25Text}.`,
    whatToDo,
    whyRecommended: `${whyRecommended} User request: ${userQuestion.slice(0, 250)}`,
    expectedBenefitPersonal,
    expectedBenefitEnvironmental,
    assumptionsUsed: [
      'This browser fallback uses only the environmental readings and deterministic scenario results already available in VAYU.',
      'A modelled scenario is not a direct measurement and is not a guaranteed health or emissions outcome.',
      'A city or grid-cell reading may differ from conditions at a specific street, building, or indoor room.',
      'No numerical benefit is claimed when the required calculation is unavailable.',
    ],
    dataReliability: `${reliabilityParts.join('; ')}. ${fallbackReason}`,
    generatedAt: new Date().toISOString(),
    modelUsed: 'VAYU browser-side deterministic fallback (no Gemini)',
    fallbackNotice: 'The explainability API did not return a usable decision. VAYU generated this local fallback from the environmental data and any deterministic calculations already available in this browser. Gemini was not used for this result.',
  };
}
