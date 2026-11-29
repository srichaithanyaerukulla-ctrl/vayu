import React, { useState } from 'react';
import { Send } from 'lucide-react';
import type {
  AirIntelligenceData,
  ExplainableDecision,
  HomeGuardAssessment,
  HouseholdProfile,
} from '../types/vayu';
import { ExplainableDecisionPanel } from './ExplainableDecisionPanel';

interface HomeGuardViewProps {
  environment: AirIntelligenceData | null;
  household: HouseholdProfile;
  onChangeHousehold: (next: HouseholdProfile) => void;
  assessment: HomeGuardAssessment | null;
  onAskHomeQuestion: (question: string) => Promise<void>;
  decision: ExplainableDecision | null;
  decisionLoading: boolean;
  decisionError: string | null;
}

const INDOOR_IMAGE_URL = '/src/assets/images/vayu_indoor_ventilation_1795269924660.jpg';

const HOME_PROMPTS = [
  'Should I open my windows now?',
  'How do I cut cooking smoke indoors without opening windows to polluted air?',
  'How should I balance CO₂ freshness and PM2.5 overnight in a bedroom?',
];

export const HomeGuardView: React.FC<HomeGuardViewProps> = ({
  environment,
  household,
  onChangeHousehold,
  assessment,
  onAskHomeQuestion,
  decision,
  decisionLoading,
  decisionError,
}) => {
  const [question, setQuestion] = useState(HOME_PROMPTS[0]);
  const [imgFailed, setImgFailed] = useState(false);

  const verdictTone =
    assessment?.windowVerdict === 'ventilate_now'
      ? 'text-[#15803D]'
      : assessment?.windowVerdict === 'brief_controlled'
      ? 'text-[#B45309]'
      : 'text-[#C2410C]';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    void onAskHomeQuestion(question.trim());
  };

  return (
    <div className="space-y-8">
      {/* Header Split with Sunlit Architectural Interior Visual */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 md:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              System 4 · Home Air Guardian
            </p>
            <h1 className="mt-1.5 text-2xl md:text-3xl font-semibold text-slate-900">
              Should I open my windows now?
            </h1>

            {assessment ? (
              <div className="mt-5 space-y-4">
                <div className={`text-xl font-semibold ${verdictTone}`}>
                  {assessment.verdictTitle}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {assessment.verdictSummary}
                </p>

                <div className="grid grid-cols-3 gap-4 border-y border-slate-100 py-4">
                  <div>
                    <div className="text-xs text-slate-500">Outdoor PM2.5</div>
                    <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                      {assessment.outdoorPm25 != null ? `${assessment.outdoorPm25} µg/m³` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Est. Indoor PM2.5</div>
                    <div className="mt-1 text-lg font-mono font-semibold text-[#0D6E6E] tabular-nums">
                      {assessment.estimatedIndoorPm25 != null ? `${assessment.estimatedIndoorPm25} µg/m³` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Best window today</div>
                    <div className="mt-1 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                      {assessment.bestVentilationWindow.label}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong className="font-semibold text-slate-800">Important nuance:</strong>{' '}
                  {assessment.closedWindowsWarning}
                </p>
              </div>
            ) : (
              <div className="mt-6 h-28 bg-slate-100 rounded animate-pulse" />
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[280px]">
          {!imgFailed ? (
            <img
              src={INDOOR_IMAGE_URL}
              alt="Sunlit living room interior with natural ventilation curtains and air purifier"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-teal-50 flex items-center justify-center p-6 text-sm text-slate-600">
              Indoor Air Management Context
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-5 text-white">
            <div className="text-xs text-slate-200">
              Indoor-to-outdoor infiltration model
            </div>
            <div className="mt-0.5 text-sm font-mono tabular-nums">
              {assessment
                ? `${Math.round(assessment.infiltrationRatio * 100)}% ambient infiltration · ~${assessment.indoorSourceBurdenUg} µg/m³ internal source load`
                : 'Calculating indoor dynamics...'}
            </div>
          </div>
        </div>
      </section>

      {/* Household Source Checklist + Prioritised Guidance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Household Source Checklist */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Household Pollution Source Checklist
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Toggle your home setup to recalculate estimated indoor PM2.5 and ventilation timing immediately.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cooking-fuel" className="block text-xs font-medium text-slate-600 mb-1">
                Primary cooking fuel
              </label>
              <select
                id="cooking-fuel"
                value={household.cookingFuel}
                onChange={(e) =>
                  onChangeHousehold({
                    ...household,
                    cookingFuel: e.target.value as HouseholdProfile['cookingFuel'],
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              >
                <option value="lpg_gas">LPG / Piped gas</option>
                <option value="induction_electric">Induction / Electric</option>
                <option value="solid_biomass">Solid fuel / Biomass</option>
              </select>
            </div>

            <div>
              <label htmlFor="floor-level" className="block text-xs font-medium text-slate-600 mb-1">
                Home elevation
              </label>
              <select
                id="floor-level"
                value={household.floorLevel}
                onChange={(e) =>
                  onChangeHousehold({
                    ...household,
                    floorLevel: e.target.value as HouseholdProfile['floorLevel'],
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              >
                <option value="ground_low">Ground / 1st–2nd floor</option>
                <option value="mid_rise">Mid-rise (3rd–7th floor)</option>
                <option value="high_rise">High-rise (8th floor+)</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {(
              [
                {
                  key: 'hasExhaust',
                  label: 'Kitchen chimney or active exhaust fan',
                  desc: 'Captures cooking aerosols and NO₂ at the stove.',
                },
                {
                  key: 'hasPurifier',
                  label: 'HEPA air purifier in bedroom / living room',
                  desc: 'Actively lowers indoor fine particulates when windows are closed.',
                },
                {
                  key: 'nearMajorRoad',
                  label: 'Within 150m of a busy road or construction site',
                  desc: 'Increases roadside dust and diesel particulate infiltration.',
                },
                {
                  key: 'usesIncenseOrSmoke',
                  label: 'Regular incense, dhoop, mosquito coils, or indoor smoking',
                  desc: 'Adds sustained indoor combustion PM2.5.',
                },
                {
                  key: 'wetMopping',
                  label: 'Wet mopping / damp dusting instead of dry sweeping',
                  desc: 'Prevents settled coarse dust from becoming airborne again.',
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="py-3.5 flex items-start justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">{item.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={household[item.key]}
                  onChange={(e) =>
                    onChangeHousehold({
                      ...household,
                      [item.key]: e.target.checked,
                    })
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0D6E6E] focus:ring-[#0D6E6E]"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Practical Household Actions & Active Indoor Risk Factors */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 md:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Practical Household Actions
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Tailored to {environment?.city ?? 'your city'}&apos;s live PM2.5 and your household checklist.
              </p>
            </div>

            {assessment && (
              <div className="divide-y divide-slate-100">
                {assessment.actions.map((action, idx) => (
                  <div key={idx} className="py-3.5 first:pt-0">
                    <div className="text-xs font-medium text-[#0D6E6E]">{action.priority}</div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{action.title}</div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{action.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {assessment && (
            <div className="border-t border-slate-200 pt-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500">
                Identified Indoor Risk Drivers
              </h3>
              {assessment.riskFactors.map((rf, idx) => (
                <div key={idx} className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">{rf.label}</span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span
                    className={
                      rf.impact === 'High'
                        ? 'text-[#C2410C] font-medium'
                        : rf.impact === 'Moderate'
                        ? 'text-[#B45309] font-medium'
                        : 'text-[#15803D] font-medium'
                    }
                  >
                    {rf.impact} impact
                  </span>
                  <span className="mx-1.5 text-slate-300">—</span>
                  <span className="text-slate-600">{rf.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Ask Home Air Guardian (Gemini 6-Part Explainable Guidance) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Ask Home Air Guardian
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Get a transparent, evidence-backed indoor recommendation grounded in outdoor readings and your home profile.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {HOME_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setQuestion(p);
                void onAskHomeQuestion(p);
              }}
              className="text-left px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors"
            >
              {p}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder="Ask about window ventilation, air purifiers, cooking smoke, or dust control..."
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
          />
          <button
            type="submit"
            disabled={decisionLoading || !environment || !question.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{decisionLoading ? 'Evaluating...' : 'Get guidance'}</span>
          </button>
        </form>
      </section>

      <ExplainableDecisionPanel
        decision={decision}
        loading={decisionLoading}
        error={decisionError}
        onRetry={() => void onAskHomeQuestion(question)}
      />
    </div>
  );
};
