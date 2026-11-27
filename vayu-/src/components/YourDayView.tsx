import React, { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import type {
  AirIntelligenceData,
  AirshiftComparison,
  ExplainableDecision,
  RoutineActivity,
} from '../types/vayu';
import { formatHour12 } from '../lib/presets';
import { ExplainableDecisionPanel } from './ExplainableDecisionPanel';

interface YourDayViewProps {
  environment: AirIntelligenceData | null;
  comparison: AirshiftComparison | null;
  persona: 'student' | 'commuter' | 'family' | 'custom';
  routine: RoutineActivity[];
  onSelectPersona: (persona: 'student' | 'commuter' | 'family') => void;
  onUpdateRoutine: (next: RoutineActivity[]) => void;
  onSaveProfile: () => Promise<void>;
  savingProfile: boolean;
  saveMessage: string | null;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onRunRoutineExplanation: () => Promise<void>;
  routineDecision: ExplainableDecision | null;
  decisionLoading: boolean;
  decisionError: string | null;
  onOpenAirshift: () => void;
}

export const YourDayView: React.FC<YourDayViewProps> = ({
  environment,
  comparison,
  persona,
  routine,
  onSelectPersona,
  onUpdateRoutine,
  onSaveProfile,
  savingProfile,
  saveMessage,
  isSignedIn,
  onRequestSignIn,
  onRunRoutineExplanation,
  routineDecision,
  decisionLoading,
  decisionError,
  onOpenAirshift,
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [newStart, setNewStart] = useState(7);
  const [newEnd, setNewEnd] = useState(8);
  const [newLocation, setNewLocation] = useState<RoutineActivity['location']>('outdoor');
  const [newIntensity, setNewIntensity] = useState<RoutineActivity['intensity']>('moderate');

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || routine.length >= 12) return;
    const endVal = newEnd > newStart ? newEnd : Math.min(23, newStart + 1);
    const category: RoutineActivity['category'] =
      newLocation === 'commute'
        ? 'commute'
        : newLocation === 'indoor'
        ? 'home'
        : newIntensity === 'vigorous'
        ? 'exercise'
        : 'walk';

    onUpdateRoutine([
      ...routine,
      {
        id: `act-${Date.now()}`,
        label: newLabel.trim().slice(0, 60),
        category,
        startHour: newStart,
        endHour: endVal,
        location: newLocation,
        intensity: newIntensity,
      },
    ]);
    setNewLabel('');
  };

  const handleHourChange = (id: string, field: 'startHour' | 'endHour', value: number) => {
    onUpdateRoutine(
      routine.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, [field]: value };
        if (next.endHour <= next.startHour) {
          next.endHour = Math.min(23, next.startHour + 1);
        }
        return next;
      })
    );
  };

  const handleRemove = (id: string) => {
    if (routine.length <= 1) return;
    onUpdateRoutine(routine.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-8">
      {/* Header + Persona Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            System 2 · Personal Exposure Intelligence
          </p>
          <h1 className="mt-1 text-2xl md:text-3xl font-semibold text-slate-900">
            Your Daily Exposure Profile
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            VAYU overlays your actual schedule against today&apos;s hourly particulate curve in{' '}
            <strong className="font-medium text-slate-900">{environment?.city ?? 'your city'}</strong> to pinpoint
            when high breathing rates coincide with elevated PM2.5.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                { id: 'student', label: 'Student' },
                { id: 'commuter', label: 'Commuter' },
                { id: 'family', label: 'Household' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPersona(p.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  persona === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isSignedIn) onRequestSignIn();
              else void onSaveProfile();
            }}
            disabled={savingProfile}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingProfile ? 'Saving...' : isSignedIn ? 'Save routine' : 'Sign in to save'}</span>
          </button>
        </div>
      </div>

      {saveMessage && (
        <p className="text-xs font-medium text-[#0D6E6E]">{saveMessage}</p>
      )}

      {/* Routine Table Mapped Against Today's Real Hourly PM2.5 */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Schedule vs. Hourly PM2.5 Exposure
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cleanest observed window today:{' '}
              <span className="font-mono text-slate-800">
                {environment?.cleanestWindow.label ?? 'Loading...'}
              </span>{' '}
              (avg PM2.5{' '}
              <span className="font-mono tabular-nums">
                {environment?.cleanestWindow.avgPm25 ?? '—'} µg/m³
              </span>
              )
            </p>
          </div>
          {comparison && (
            <div className="text-right">
              <div className="text-xs text-slate-500">Baseline inhaled PM2.5 dose</div>
              <div className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                {comparison.personalExposure.baselineDailyDoseUg} µg/day
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-3 px-6">Activity</th>
                <th className="py-3 px-4">Window</th>
                <th className="py-3 px-4">Context</th>
                <th className="py-3 px-4 text-right">Effective PM2.5</th>
                <th className="py-3 px-4 text-right">Inhaled Dose</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {routine.map((act) => {
                const row = comparison?.activityBreakdown.find((b) => b.id === act.id);
                const highRisk = (row?.baselineAvgPm25 ?? 0) >= 45 && act.location !== 'indoor';

                return (
                  <tr key={act.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-slate-900">{act.label}</div>
                      {highRisk && (
                        <div className="text-xs text-[#C2410C] mt-0.5">
                          Overlaps elevated particulate period
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
                        <select
                          aria-label={`Start hour for ${act.label}`}
                          value={act.startHour}
                          onChange={(e) => handleHourChange(act.id, 'startHour', Number(e.target.value))}
                          className="border border-slate-200 rounded px-1.5 py-1 bg-white text-slate-800"
                        >
                          {Array.from({ length: 23 }, (_, h) => (
                            <option key={h} value={h}>
                              {formatHour12(h)}
                            </option>
                          ))}
                        </select>
                        <span className="text-slate-400">–</span>
                        <select
                          aria-label={`End hour for ${act.label}`}
                          value={act.endHour}
                          onChange={(e) => handleHourChange(act.id, 'endHour', Number(e.target.value))}
                          className="border border-slate-200 rounded px-1.5 py-1 bg-white text-slate-800"
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h} disabled={h <= act.startHour}>
                              {formatHour12(h)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <span className="capitalize">{act.location}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="capitalize">{act.intensity} breathing</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-sm tabular-nums text-slate-800">
                      {row ? `${row.baselineAvgPm25} µg/m³` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-sm font-medium tabular-nums text-slate-900">
                      {row ? `${row.baselineDoseUg} µg` : '—'}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemove(act.id)}
                        disabled={routine.length <= 1}
                        aria-label={`Remove ${act.label}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Routine Block Form */}
        <form
          onSubmit={handleAddActivity}
          className="px-6 py-4 bg-slate-50/70 border-t border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4">
            <label htmlFor="new-act-label" className="block text-xs font-medium text-slate-600 mb-1">
              Add routine block
            </label>
            <input
              id="new-act-label"
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. Evening dog walk or gym"
              maxLength={60}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="new-act-start" className="block text-xs font-medium text-slate-600 mb-1">
              Start
            </label>
            <select
              id="new-act-start"
              value={newStart}
              onChange={(e) => setNewStart(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
            >
              {Array.from({ length: 23 }, (_, h) => (
                <option key={h} value={h}>
                  {formatHour12(h)}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="new-act-end" className="block text-xs font-medium text-slate-600 mb-1">
              End
            </label>
            <select
              id="new-act-end"
              value={newEnd}
              onChange={(e) => setNewEnd(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h} disabled={h <= newStart}>
                  {formatHour12(h)}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="new-act-loc" className="block text-xs font-medium text-slate-600 mb-1">
              Setting
            </label>
            <select
              id="new-act-loc"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value as RoutineActivity['location'])}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="outdoor">Outdoor</option>
              <option value="commute">Commute</option>
              <option value="indoor">Indoor</option>
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-2">
            <select
              aria-label="Exertion level"
              value={newIntensity}
              onChange={(e) => setNewIntensity(e.target.value as RoutineActivity['intensity'])}
              className="w-full px-2 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="rest">Rest</option>
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="vigorous">Vigorous</option>
            </select>
            <button
              type="submit"
              disabled={!newLabel.trim() || routine.length >= 12}
              className="inline-flex items-center justify-center p-2 text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 shrink-0"
              aria-label="Add activity"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>
      </section>

      {/* Action Bar -> Explain Schedule or Compare in AirShift */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-6">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Generate evidence-backed guidance for this schedule
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            VAYU interprets your deterministic hourly dose table into a 6-part explainable plan, or lets you test alternatives in AIRSHIFT.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void onRunRoutineExplanation()}
            disabled={decisionLoading || !environment}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {decisionLoading ? 'Analysing routine...' : 'Analyse my schedule'}
          </button>
          <button
            type="button"
            onClick={onOpenAirshift}
            className="px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Simulate changes in AirShift
          </button>
        </div>
      </div>

      <ExplainableDecisionPanel
        decision={routineDecision}
        loading={decisionLoading}
        error={decisionError}
        onRetry={() => void onRunRoutineExplanation()}
      />
    </div>
  );
};
