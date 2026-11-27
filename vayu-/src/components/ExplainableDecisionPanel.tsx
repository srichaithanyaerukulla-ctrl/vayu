import React from 'react';
import type { ExplainableDecision } from '../types/vayu';

interface ExplainableDecisionPanelProps {
  decision: ExplainableDecision | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

export const ExplainableDecisionPanel: React.FC<ExplainableDecisionPanelProps> = ({
  decision,
  loading,
  error,
  onRetry,
}) => {
  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5" aria-busy="true">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="h-5 w-64 bg-slate-200/80 rounded animate-pulse" />
          <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="h-3.5 w-32 bg-slate-200/70 rounded animate-pulse" />
            <div className="h-14 w-full bg-slate-100 rounded animate-pulse" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-32 bg-slate-200/70 rounded animate-pulse" />
            <div className="h-14 w-full bg-slate-100 rounded animate-pulse" />
          </div>
        </div>
        <div className="h-20 w-full bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6">
        <p className="text-sm font-semibold text-red-800">
          Explainable decision analysis could not be generated
        </p>
        <p className="mt-1 text-sm text-slate-600">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  if (!decision) return null;

  const formattedTime = new Date(decision.generatedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Explainable Decision Breakdown
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Interpreted from verified backend calculations · Generated at{' '}
            <span className="font-mono tabular-nums">{formattedTime}</span> · Model:{' '}
            <span className="font-mono">{decision.modelUsed}</span>
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500">
          6-Part Evidence Standard
        </span>
      </div>

      {decision.fallbackNotice && (
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-3.5 text-xs text-amber-900 leading-relaxed">
          <strong className="font-semibold text-amber-950">Transparency disclosure:</strong>{' '}
          {decision.fallbackNotice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
        <div>
          <h4 className="text-xs font-semibold text-slate-500 mb-1.5">
            01. What is happening
          </h4>
          <p className="text-sm text-slate-800 leading-relaxed">
            {decision.whatIsHappening}
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold text-[#0D6E6E] mb-1.5">
            02. What you should do
          </h4>
          <p className="text-sm text-slate-900 font-medium leading-relaxed">
            {decision.whatToDo}
          </p>
        </div>

        <div className="md:col-span-2 border-t border-slate-100 pt-5">
          <h4 className="text-xs font-semibold text-slate-500 mb-1.5">
            03. Why this is recommended
          </h4>
          <p className="text-sm text-slate-700 leading-relaxed">
            {decision.whyRecommended}
          </p>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h4 className="text-xs font-semibold text-slate-500 mb-1.5">
            04a. Expected benefit — Personal exposure
          </h4>
          <p className="text-sm text-slate-800 leading-relaxed">
            {decision.expectedBenefitPersonal}
          </p>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h4 className="text-xs font-semibold text-slate-500 mb-1.5">
            04b. Expected benefit — Environmental impact
          </h4>
          <p className="text-sm text-slate-800 leading-relaxed">
            {decision.expectedBenefitEnvironmental}
          </p>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h4 className="text-xs font-semibold text-slate-500 mb-2">
            05. Assumptions used
          </h4>
          <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
            {decision.assumptionsUsed.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h4 className="text-xs font-semibold text-slate-500 mb-1.5">
            06. Reliability of underlying data
          </h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            {decision.dataReliability}
          </p>
        </div>
      </div>
    </section>
  );
};
