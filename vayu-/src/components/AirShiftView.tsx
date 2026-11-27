import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bookmark, ChevronDown, ChevronUp, Send, Trash2 } from 'lucide-react';
import type {
  AirIntelligenceData,
  AirshiftComparison,
  AirshiftScenarioConfig,
  CommuteMode,
  ExplainableDecision,
  IndoorProtectionMode,
  OutdoorTimingShift,
} from '../types/vayu';
import { COMMUTE_OPTIONS, INDOOR_OPTIONS } from '../lib/presets';
import type { SavedAirshiftRecord } from '../lib/firestoreStore';
import { ExplainableDecisionPanel } from './ExplainableDecisionPanel';

interface AirShiftViewProps {
  environment: AirIntelligenceData | null;
  config: AirshiftScenarioConfig;
  onChangeConfig: (next: AirshiftScenarioConfig) => void;
  comparison: AirshiftComparison | null;
  analyzing: boolean;
  onAskDecision: (question: string) => Promise<void>;
  decision: ExplainableDecision | null;
  decisionLoading: boolean;
  decisionError: string | null;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onSaveScenario: (title: string, notes: string) => Promise<void>;
  savingScenario: boolean;
  savedScenarios: SavedAirshiftRecord[];
  onDeleteScenario: (id: string) => Promise<void>;
}

const KILLER_PROMPTS = [
  'How can I reduce my exposure tomorrow without changing my college timings?',
  'Is cycling better than taking a bus when PM2.5 is elevated today?',
  'What single routine change lowers my inhaled dose most without buying a purifier?',
];

export const AirShiftView: React.FC<AirShiftViewProps> = ({
  environment,
  config,
  onChangeConfig,
  comparison,
  analyzing,
  onAskDecision,
  decision,
  decisionLoading,
  decisionError,
  isSignedIn,
  onRequestSignIn,
  onSaveScenario,
  savingScenario,
  savedScenarios,
  onDeleteScenario,
}) => {
  const [question, setQuestion] = useState(KILLER_PROMPTS[0]);
  const [showAssumptions, setShowAssumptions] = useState(true);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    void onAskDecision(question.trim());
  };

  const handleSave = async () => {
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    const baseLabel = COMMUTE_OPTIONS.find((o) => o.value === config.baselineCommuteMode)?.label ?? config.baselineCommuteMode;
    const altLabel = COMMUTE_OPTIONS.find((o) => o.value === config.alternativeCommuteMode)?.label ?? config.alternativeCommuteMode;
    const title = `${baseLabel.split(' ')[0]} → ${altLabel.split(' ')[0]} (${config.commuteDistanceKm} km)`;
    await onSaveScenario(title, question.slice(0, 350));
    setSaveNotice('Scenario saved to your account.');
    setTimeout(() => setSaveNotice(null), 3500);
  };

  const chartData =
    comparison?.activityBreakdown.map((row) => ({
      name: row.label.length > 16 ? `${row.label.slice(0, 15)}…` : row.label,
      Baseline: row.baselineDoseUg,
      Alternative: row.alternativeDoseUg,
    })) ?? [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold text-[#0D6E6E]">
            System 3 · Signature Decision Simulator
          </p>
          <h1 className="mt-1 text-2xl md:text-3xl font-semibold text-slate-900">
            AIRSHIFT Engine — What happens if you change your routine?
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            Every calculation below runs deterministically against today&apos;s live hourly PM2.5 curve for{' '}
            <strong className="font-medium text-slate-900">{environment?.city ?? 'your city'}</strong>. Personal
            inhaled exposure and avoided transport emissions are calculated and displayed strictly separately.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={savingScenario || !comparison}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>{savingScenario ? 'Saving...' : isSignedIn ? 'Save comparison' : 'Sign in to save'}</span>
        </button>
      </div>

      {saveNotice && <p className="text-xs font-medium text-[#0D6E6E]">{saveNotice}</p>}

      {/* Three Decision Levers */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            Configure Baseline vs. Alternative Routine
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.keepFixedWorkStudyTimings}
              onChange={(e) =>
                onChangeConfig({ ...config, keepFixedWorkStudyTimings: e.target.checked })
              }
              className="rounded border-slate-300 text-[#0D6E6E] focus:ring-[#0D6E6E]"
            />
            <span>Lock college / office timings unchanged</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Lever 1: Commute Method */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-slate-500">
              01. Commute method &amp; distance
            </h3>
            <div>
              <label htmlFor="base-commute" className="block text-xs text-slate-600 mb-1">
                Current commute
              </label>
              <select
                id="base-commute"
                value={config.baselineCommuteMode}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    baselineCommuteMode: e.target.value as CommuteMode,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              >
                {COMMUTE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.co2Note})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="alt-commute" className="block text-xs text-slate-600 mb-1">
                Alternative commute
              </label>
              <select
                id="alt-commute"
                value={config.alternativeCommuteMode}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    alternativeCommuteMode: e.target.value as CommuteMode,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#0D6E6E]/40 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              >
                {COMMUTE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.co2Note})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                <label htmlFor="commute-km">Daily round-trip distance</label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {config.commuteDistanceKm} km/day
                </span>
              </div>
              <input
                id="commute-km"
                type="range"
                min={2}
                max={60}
                step={1}
                value={config.commuteDistanceKm}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    commuteDistanceKm: Number(e.target.value),
                  })
                }
                className="w-full accent-[#0D6E6E]"
              />
            </div>
          </div>

          {/* Lever 2: Outdoor Activity Timing */}
          <div className="space-y-3 lg:border-l lg:border-slate-100 lg:pl-6">
            <h3 className="text-xs font-semibold text-slate-500">
              02. Outdoor exercise &amp; walk timing
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Today&apos;s cleanest observed window:{' '}
              <span className="font-mono text-slate-800">
                {environment?.cleanestWindow.label ?? 'Updating...'}
              </span>{' '}
              (avg PM2.5{' '}
              <span className="font-mono tabular-nums">
                {environment?.cleanestWindow.avgPm25 ?? '—'} µg/m³
              </span>
              ).
            </p>
            <div className="space-y-2 pt-1">
              {(
                [
                  {
                    value: 'keep_current',
                    title: 'Keep current outdoor schedule',
                    desc: 'No change to morning walk or evening exercise.',
                  },
                  {
                    value: 'shift_cleanest_window',
                    title: 'Shift to cleanest observed window',
                    desc: 'Uses actual forecast minimum rather than an invented slot.',
                  },
                  {
                    value: 'move_indoors',
                    title: 'Move outdoor exercise indoors',
                    desc: 'Avoids elevated ambient particulate inhalation.',
                  },
                ] as { value: OutdoorTimingShift; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, outdoorTimingShift: opt.value })}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                    config.outdoorTimingShift === opt.value
                      ? 'border-[#0D6E6E] bg-[#0D6E6E]/5 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Lever 3: Indoor Air Management */}
          <div className="space-y-4 lg:border-l lg:border-slate-100 lg:pl-6">
            <h3 className="text-xs font-semibold text-slate-500">
              03. Indoor air management
            </h3>
            <div>
              <label htmlFor="base-indoor" className="block text-xs text-slate-600 mb-1">
                Current home protection
              </label>
              <select
                id="base-indoor"
                value={config.baselineIndoorProtection}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    baselineIndoorProtection: e.target.value as IndoorProtectionMode,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              >
                {INDOOR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="alt-indoor" className="block text-xs text-slate-600 mb-1">
                Improved indoor protection
              </label>
              <select
                id="alt-indoor"
                value={config.alternativeIndoorProtection}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    alternativeIndoorProtection: e.target.value as IndoorProtectionMode,
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#0D6E6E]/40 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              >
                {INDOOR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {comparison && (
              <p className="text-xs text-slate-600 leading-relaxed pt-1">
                {comparison.indoorProtection.infiltrationChangeNote}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* STRICTLY SEPARATED DUAL IMPACT CARDS (NEVER COMBINED) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Metric A: Personal Exposure */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-800">Personal Exposure Impact</span>
              <span>Separate metric · Health dose</span>
            </div>

            {analyzing && !comparison ? (
              <div className="h-24 mt-4 bg-slate-100 rounded animate-pulse" />
            ) : comparison ? (
              <>
                <div className="mt-5 flex items-baseline gap-4">
                  <span
                    className={`text-4xl font-mono font-semibold tabular-nums ${
                      comparison.personalExposure.reductionPct > 0
                        ? 'text-[#15803D]'
                        : comparison.personalExposure.reductionPct < 0
                        ? 'text-[#C2410C]'
                        : 'text-slate-900'
                    }`}
                  >
                    {comparison.personalExposure.reductionPct > 0
                      ? `-${comparison.personalExposure.reductionPct}%`
                      : comparison.personalExposure.reductionPct < 0
                      ? `+${Math.abs(comparison.personalExposure.reductionPct)}%`
                      : '0%'}
                  </span>
                  <span className="text-sm text-slate-600">
                    daily inhaled PM2.5 dose
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                  <div>
                    <div className="text-xs text-slate-500">Baseline routine</div>
                    <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                      {comparison.personalExposure.baselineDailyDoseUg} µg
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {comparison.personalExposure.baselineAvgEffectivePm25 != null
                        ? `avg ${comparison.personalExposure.baselineAvgEffectivePm25} µg/m³`
                        : 'avg —'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Alternative routine</div>
                    <div className="mt-1 text-lg font-mono font-semibold text-[#0D6E6E] tabular-nums">
                      {comparison.personalExposure.alternativeDailyDoseUg} µg
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {comparison.personalExposure.alternativeAvgEffectivePm25 != null
                        ? `avg ${comparison.personalExposure.alternativeAvgEffectivePm25} µg/m³`
                        : 'avg —'}
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-xs text-slate-600 leading-relaxed">
                  {comparison.personalExposure.summary}
                </p>
              </>
            ) : null}
          </div>
        </div>

        {/* Metric B: Environmental Impact */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-800">Environmental Impact</span>
              <span>Separate metric · Transport emissions</span>
            </div>

            {analyzing && !comparison ? (
              <div className="h-24 mt-4 bg-slate-100 rounded animate-pulse" />
            ) : comparison ? (
              <>
                <div className="mt-5 flex items-baseline gap-4">
                  <span
                    className={`text-4xl font-mono font-semibold tabular-nums ${
                      comparison.environmentalImpact.co2AvoidedGramsPerDay > 0
                        ? 'text-[#0D6E6E]'
                        : comparison.environmentalImpact.co2AvoidedGramsPerDay < 0
                        ? 'text-[#C2410C]'
                        : 'text-slate-900'
                    }`}
                  >
                    {comparison.environmentalImpact.co2AvoidedGramsPerDay > 0
                      ? `-${comparison.environmentalImpact.co2AvoidedGramsPerDay.toLocaleString()} g`
                      : comparison.environmentalImpact.co2AvoidedGramsPerDay < 0
                      ? `+${Math.abs(comparison.environmentalImpact.co2AvoidedGramsPerDay).toLocaleString()} g`
                      : '0 g'}
                  </span>
                  <span className="text-sm text-slate-600">CO₂e per commute day</span>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-4 border-t border-slate-100 pt-4">
                  <div>
                    <div className="text-xs text-slate-500">Baseline</div>
                    <div className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                      {comparison.environmentalImpact.baselineDailyCo2Grams.toLocaleString()} g
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Alternative</div>
                    <div className="mt-1 text-base font-mono font-semibold text-[#0D6E6E] tabular-nums">
                      {comparison.environmentalImpact.alternativeDailyCo2Grams.toLocaleString()} g
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">22-day month</div>
                    <div className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                      {comparison.environmentalImpact.co2AvoidedKgPerMonth > 0
                        ? `-${comparison.environmentalImpact.co2AvoidedKgPerMonth} kg`
                        : `${comparison.environmentalImpact.co2AvoidedKgPerMonth} kg`}
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-xs text-slate-600 leading-relaxed">
                  {comparison.environmentalImpact.summary}
                </p>
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* Killer Constraint Interaction -> Gemini 6-Part Explainability */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Ask the VAYU Decision Intelligence Engine
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Pose a real-life constraint. Backend calculations run first, and Gemini interprets the verified numbers into a 6-part explainable decision.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {KILLER_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setQuestion(p);
                void onAskDecision(p);
              }}
              className="text-left px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors"
            >
              {p}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmitQuestion} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder="e.g. How can I reduce my exposure tomorrow without changing my college timings?"
            className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
          />
          <button
            type="submit"
            disabled={decisionLoading || !environment || !question.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{decisionLoading ? 'Generating...' : 'Explain decision'}</span>
          </button>
        </form>
      </section>

      <ExplainableDecisionPanel
        decision={decision}
        loading={decisionLoading}
        error={decisionError}
        onRetry={() => void onAskDecision(question)}
      />

      {/* Activity-by-Activity Quantified Comparison Chart + Table */}
      {comparison && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Activity-by-Activity Exposure Shift (µg inhaled PM2.5)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {comparison.dataReliability}
              </p>
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Baseline" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Alternative" fill="#0D6E6E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto border-t border-slate-100 pt-4">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Activity</th>
                  <th className="py-2.5 px-3 font-medium">Baseline</th>
                  <th className="py-2.5 px-3 font-medium">Alternative</th>
                  <th className="py-2.5 px-3 text-right font-medium">Baseline Dose</th>
                  <th className="py-2.5 px-3 text-right font-medium">Alternative Dose</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparison.activityBreakdown.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{row.label}</div>
                      <div className="text-slate-500 mt-0.5">{row.note}</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {row.baselineTimeLabel}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {row.alternativeTimeLabel}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.baselineDoseUg} µg
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {row.alternativeDoseUg} µg
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-mono tabular-nums font-medium ${
                        row.changePct > 0
                          ? 'text-[#15803D]'
                          : row.changePct < 0
                          ? 'text-[#C2410C]'
                          : 'text-slate-500'
                      }`}
                    >
                      {row.changePct > 0 ? `-${row.changePct}%` : row.changePct < 0 ? `+${Math.abs(row.changePct)}%` : '0%'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Transparent Methodology & Assumptions */}
          <div className="border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setShowAssumptions((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <span>Calculation methodology &amp; assumptions</span>
              {showAssumptions ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showAssumptions && (
              <ul className="mt-3 space-y-1.5 text-xs text-slate-600 list-disc pl-4 leading-relaxed">
                {comparison.assumptions.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Saved Cloud Comparisons */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">Saved AIRSHIFT Scenarios</h2>
        {!isSignedIn ? (
          <p className="mt-2 text-xs text-slate-500">
            Sign in with Google to persist your routine comparisons in Firestore across sessions.
          </p>
        ) : savedScenarios.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            No saved comparisons yet. Configure a routine shift above and select &ldquo;Save comparison&rdquo;.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Scenario</th>
                  <th className="py-2 px-3 font-medium">City</th>
                  <th className="py-2 px-3 text-right font-medium">Exposure Shift</th>
                  <th className="py-2 px-3 text-right font-medium">CO₂e Avoided</th>
                  <th className="py-2 pl-3 text-right font-medium">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {savedScenarios.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{item.title}</td>
                    <td className="py-2.5 px-3 text-slate-600">{item.city}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#15803D]">
                      {item.exposureReductionPct > 0 ? `-${item.exposureReductionPct}%` : `${item.exposureReductionPct}%`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0D6E6E]">
                      {item.emissionsAvoidedGrams} g/day
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteScenario(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
