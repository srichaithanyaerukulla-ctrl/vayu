import React, { useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  InfoWindow,
  Pin,
  useAdvancedMarkerRef,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { Check, Copy, MapPin, ThumbsUp } from 'lucide-react';
import type {
  CityPreset,
  CommunityCluster,
  CommunityReportItem,
  ReportCategory,
  ReportSeverity,
} from '../types/vayu';
import { REPORT_CATEGORIES } from '../lib/presets';

interface CommunityAirViewProps {
  selectedCity: CityPreset;
  reports: CommunityReportItem[];
  loadingReports: boolean;
  currentUserId: string | null;
  onRequestSignIn: () => void;
  onCreateReport: (input: {
    city: string;
    areaName: string;
    lat: number;
    lng: number;
    category: ReportCategory;
    severity: ReportSeverity;
    description: string;
  }) => Promise<void>;
  onCorroborate: (report: CommunityReportItem) => Promise<void>;
}

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * 111;
  const dLng = (lng2 - lng1) * 111 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLng);
}

function getCategoryLabel(cat: ReportCategory): string {
  return REPORT_CATEGORIES.find((c) => c.value === cat)?.short ?? cat;
}

function getSeverityPinColor(severity: ReportSeverity): { bg: string; border: string } {
  if (severity === 'high') return { bg: '#B91C1C', border: '#7F1D1D' };
  if (severity === 'moderate') return { bg: '#C2410C', border: '#7C2D12' };
  return { bg: '#0D6E6E', border: '#084C4C' };
}

interface ReportMarkerProps {
  report: CommunityReportItem;
  isSelected: boolean;
  onSelect: (id: string | null) => void;
  onCorroborate: (report: CommunityReportItem) => void;
  currentUserId: string | null;
}

const ReportMarker: React.FC<ReportMarkerProps> = ({
  report,
  isSelected,
  onSelect,
  onCorroborate,
  currentUserId,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const colors = getSeverityPinColor(report.severity);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: report.lat, lng: report.lng }}
        onClick={() => onSelect(isSelected ? null : report.id)}
        title={`${report.areaName} — ${getCategoryLabel(report.category)}`}
      >
        <Pin background={colors.bg} borderColor={colors.border} glyphColor="#FFFFFF" />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => onSelect(null)} maxWidth={260}>
          <div className="p-1 text-slate-900 space-y-1.5">
            <div className="text-xs font-semibold text-slate-900">{report.areaName}</div>
            <div className="text-[11px] text-slate-500">
              {getCategoryLabel(report.category)} · {report.severity} · {report.verificationStatus}
            </div>
            <p className="text-xs text-slate-700 leading-snug">{report.description}</p>
            <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500">
              <span>{report.corroborationCount} observation(s)</span>
              {currentUserId && currentUserId !== report.uid && (
                <button
                  type="button"
                  onClick={() => onCorroborate(report)}
                  className="text-[#0D6E6E] font-semibold hover:underline"
                >
                  Corroborate
                </button>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const CommunityAirView: React.FC<CommunityAirViewProps> = ({
  selectedCity,
  reports,
  loadingReports,
  currentUserId,
  onRequestSignIn,
  onCreateReport,
  onCorroborate,
}) => {
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ReportCategory | 'all'>('all');
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number }>({
    lat: selectedCity.lat,
    lng: selectedCity.lng,
  });
  const [areaName, setAreaName] = useState('');
  const [category, setCategory] = useState<ReportCategory>('waste_burning');
  const [severity, setSeverity] = useState<ReportSeverity>('moderate');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedClusterId, setCopiedClusterId] = useState<string | null>(null);

  // Filter reports by category
  const filteredReports = useMemo(() => {
    if (categoryFilter === 'all') return reports;
    return reports.filter((r) => r.category === categoryFilter);
  }, [reports, categoryFilter]);

  // Spatial clustering (~2.5 km radius) to detect recurring community patterns
  const clusters: CommunityCluster[] = useMemo(() => {
    const visited: Record<string, boolean> = {};
    const result: CommunityCluster[] = [];

    for (const r of reports) {
      if (visited[r.id]) continue;
      const members = [r];
      visited[r.id] = true;

      for (const other of reports) {
        if (visited[other.id]) continue;
        if (distanceKm(r.lat, r.lng, other.lat, other.lng) <= 2.5) {
          members.push(other);
          visited[other.id] = true;
        }
      }

      const totalCorroborations = members.reduce((sum, m) => sum + m.corroborationCount, 0);
      if (members.length >= 2 || totalCorroborations >= 3) {
        const catCounts: Record<string, number> = {};
        for (const m of members) {
          catCounts[m.category] = (catCounts[m.category] ?? 0) + 1;
        }
        const dominantCategory = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0][0] as ReportCategory;
        const dates = members.map((m) => new Date(m.createdAtIso).getTime()).sort((a, b) => a - b);
        const startDate = new Date(dates[0]).toLocaleDateString();
        const endDate = new Date(dates[dates.length - 1]).toLocaleDateString();

        result.push({
          id: `cluster-${r.id}`,
          areaName: r.areaName,
          city: r.city,
          centerLat: Number((members.reduce((s, m) => s + m.lat, 0) / members.length).toFixed(4)),
          centerLng: Number((members.reduce((s, m) => s + m.lng, 0) / members.length).toFixed(4)),
          reportCount: members.length,
          totalCorroborations,
          dominantCategory,
          dateRangeLabel: startDate === endDate ? startDate : `${startDate} – ${endDate}`,
          verificationSummary: members.some((m) => m.verificationStatus === 'corroborated')
            ? 'Community-corroborated pattern (pending official verification)'
            : 'Unverified recurring citizen observations',
          reports: members,
        });
      }
    }

    return result.sort((a, b) => b.totalCorroborations - a.totalCorroborations);
  }, [reports]);

  const handleMapClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail.latLng;
    if (latLng) {
      setPinCoords({
        lat: Number(latLng.lat.toFixed(5)),
        lng: Number(latLng.lng.toFixed(5)),
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequestSignIn();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await onCreateReport({
        city: selectedCity.name,
        areaName,
        lat: pinCoords.lat,
        lng: pinCoords.lng,
        category,
        severity,
        description,
      });
      setAreaName('');
      setDescription('');
      setFeedback({
        type: 'ok',
        text: 'Observation recorded as unverified citizen data. Community corroboration helps surface recurring hotspots.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit observation.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCorroborateClick = async (report: CommunityReportItem) => {
    if (!currentUserId) {
      onRequestSignIn();
      return;
    }
    setFeedback(null);
    try {
      await onCorroborate(report);
      setFeedback({ type: 'ok', text: `Corroborated observation in ${report.areaName}.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not corroborate observation.',
      });
    }
  };

  const handleCopyStructuredReport = (cluster: CommunityCluster) => {
    const text = [
      'VAYU COMMUNITY AIR NETWORK — STRUCTURED ENVIRONMENTAL OBSERVATION BRIEF',
      `Location: ${cluster.areaName}, ${cluster.city} (${cluster.centerLat}, ${cluster.centerLng})`,
      `Reporting Frequency: ${cluster.reportCount} citizen report(s), ${cluster.totalCorroborations} total corroboration(s)`,
      `Date Window: ${cluster.dateRangeLabel}`,
      `Primary Observation Type: ${getCategoryLabel(cluster.dominantCategory)}`,
      `Verification Status: ${cluster.verificationSummary}`,
      '',
      'Recorded Citizen Notes:',
      ...cluster.reports.map(
        (r, i) => `  ${i + 1}. [${new Date(r.createdAtIso).toLocaleDateString()}] (${r.severity}) ${r.description}`
      ),
      '',
      'Evidentiary Disclaimer: Citizen observations identify potential recurring environmental concerns for follow-up inspection. They do not constitute verified regulatory proof of pollution or wrongdoing.',
    ].join('\n');

    void navigator.clipboard.writeText(text);
    setCopiedClusterId(cluster.id);
    setTimeout(() => setCopiedClusterId(null), 2500);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            System 5 · Community Air Network
          </p>
          <h1 className="mt-1 text-2xl md:text-3xl font-semibold text-slate-900">
            Collective Observations &amp; Recurring Patterns
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            Log visible smoke, open waste burning, construction dust, or unusual odours. VAYU aggregates nearby reports into structured civic briefs while clearly marking verification status.
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({reports.length})
          </button>
          {REPORT_CATEGORIES.slice(0, 3).map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategoryFilter(cat.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat.value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.short}
            </button>
          ))}
        </div>
      </div>

      {/* Map + Log Observation Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Google Map */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-medium text-slate-900">
              Live Observation Map · {selectedCity.name}
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              Click map to position pin ({pinCoords.lat.toFixed(4)}, {pinCoords.lng.toFixed(4)})
            </span>
          </div>

          <div className="h-[420px] w-full relative bg-slate-100">
            {MAPS_API_KEY ? (
              <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']} language="en" region="IN">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={{ lat: selectedCity.lat, lng: selectedCity.lng }}
                  center={{ lat: pinCoords.lat, lng: pinCoords.lng }}
                  defaultZoom={12}
                  gestureHandling="greedy"
                  onClick={handleMapClick}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  {/* Draft Pin Location */}
                  <AdvancedMarker
                    position={pinCoords}
                    title="Selected location for new observation"
                  >
                    <Pin background="#0F172A" borderColor="#0F172A" glyphColor="#FFFFFF" scale={0.9} />
                  </AdvancedMarker>

                  {/* Persisted Firestore Community Reports */}
                  {filteredReports.map((r) => (
                    <ReportMarker
                      key={r.id}
                      report={r}
                      isSelected={selectedReportId === r.id}
                      onSelect={setSelectedReportId}
                      onCorroborate={(rep) => void handleCorroborateClick(rep)}
                      currentUserId={currentUserId}
                    />
                  ))}
                </GoogleMap>
              </APIProvider>
            ) : (
              <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-slate-600">
                Google Maps API key is initializing. Refresh after setup completes to view the interactive map.
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>
              Notice: Community observations are unverified citizen reports and do not represent legal proof of violation.
            </span>
            <button
              type="button"
              onClick={() => setPinCoords({ lat: selectedCity.lat, lng: selectedCity.lng })}
              className="text-[#0D6E6E] font-medium hover:underline whitespace-nowrap"
            >
              Reset pin to {selectedCity.name}
            </button>
          </div>
        </div>

        {/* Submit Citizen Observation Form */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Log Local Air Observation
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Pin exact coordinates on the map and record factual local conditions. No email or private contact info is published.
              </p>
            </div>

            <div>
              <label htmlFor="obs-area" className="block text-xs font-medium text-slate-600 mb-1">
                Area or landmark name
              </label>
              <input
                id="obs-area"
                type="text"
                required
                maxLength={100}
                value={areaName}
                onChange={(e) => setAreaName(e.target.value)}
                placeholder="e.g. Ring Road Junction, Sector 14"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="obs-cat" className="block text-xs font-medium text-slate-600 mb-1">
                  Observation type
                </label>
                <select
                  id="obs-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ReportCategory)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
                >
                  {REPORT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="obs-sev" className="block text-xs font-medium text-slate-600 mb-1">
                  Observed intensity
                </label>
                <select
                  id="obs-sev"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as ReportSeverity)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
                >
                  <option value="low">Low — localised / brief</option>
                  <option value="moderate">Moderate — visible across block</option>
                  <option value="high">High — dense smoke / recurring</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="obs-desc" className="block text-xs font-medium text-slate-600 mb-1">
                Factual description (min 5 chars)
              </label>
              <textarea
                id="obs-desc"
                rows={3}
                required
                minLength={5}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what you observe, time of day, and whether it recurs..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#0D6E6E]" />
                {pinCoords.lat.toFixed(4)}, {pinCoords.lng.toFixed(4)}
              </span>
              <span>Status: unverified</span>
            </div>

            {feedback && (
              <p
                className={`text-xs leading-relaxed ${
                  feedback.type === 'ok' ? 'text-[#0D6E6E] font-medium' : 'text-red-700'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors disabled:opacity-50"
            >
              {submitting
                ? 'Submitting observation...'
                : currentUserId
                ? 'Submit community observation'
                : 'Sign in with Google to submit'}
            </button>
          </form>
        </div>
      </section>

      {/* Recurring Pattern Aggregation & Structured Civic Reports */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Detected Recurring Patterns &amp; Structured Briefs
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            When 2 or more reports cluster within 2.5 km (or receive 3+ corroborations), VAYU compiles a structured brief ready for civic review.
          </p>
        </div>

        {clusters.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No multi-report clusters detected yet. As residents log and corroborate nearby observations, recurring hotspot briefs appear automatically here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {clusters.map((cluster) => (
              <div
                key={cluster.id}
                className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900 text-sm">{cluster.areaName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cluster.city}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {cluster.reportCount} reports / {cluster.totalCorroborations} corroborations
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Primary type: <strong className="font-medium text-slate-800">{getCategoryLabel(cluster.dominantCategory)}</strong>
                    <span className="mx-1.5 text-slate-300">·</span>
                    Dates: <span className="font-mono tabular-nums">{cluster.dateRangeLabel}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    {cluster.verificationSummary}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyStructuredReport(cluster)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
                >
                  {copiedClusterId === cluster.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      <span>Brief copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy structured report</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Community Observations Feed */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Community Observations
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {filteredReports.length} shown
          </span>
        </div>

        {loadingReports ? (
          <div className="p-6 space-y-3">
            <div className="h-12 bg-slate-100 rounded animate-pulse" />
            <div className="h-12 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-800">No observations logged yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Pin a location on the map above and submit the first citizen observation for your area.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                  <th className="py-3 px-6 font-medium">Location &amp; Notes</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 text-right font-medium">Corroborations</th>
                  <th className="py-3 px-6 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-6 max-w-md">
                      <div className="font-medium text-slate-900">
                        {r.areaName}{' '}
                        <span className="text-slate-400 font-normal">· {r.city}</span>
                      </div>
                      <p className="text-slate-600 mt-0.5 leading-relaxed">{r.description}</p>
                      <div className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                        {r.authorDisplayName} · {new Date(r.createdAtIso).toLocaleDateString()} ·{' '}
                        {r.lat.toFixed(3)}, {r.lng.toFixed(3)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700">
                      <div>{getCategoryLabel(r.category)}</div>
                      <div className="text-slate-400 capitalize">{r.severity} intensity</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap capitalize text-slate-700">
                      {r.verificationStatus.replace('_', ' ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {r.corroborationCount}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      {currentUserId === r.uid ? (
                        <span className="text-slate-400">Your report</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleCorroborateClick(r)}
                          className="inline-flex items-center gap-1 text-[#0D6E6E] font-medium hover:underline"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>Corroborate</span>
                        </button>
                      )}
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
