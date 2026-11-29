import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Check, Copy, MapPin, ThumbsUp } from 'lucide-react';
import type {
  CityPreset,
  CommunityCluster,
  CommunityReportItem,
  ReportCategory,
  ReportSeverity,
} from '../types/vayu';
import { REPORT_CATEGORIES } from '../lib/presets';
import { MAP_TILE_SIZE, projectMapCoordinate, unprojectMapPixel } from '../lib/mapProjection';

interface CommunityAirViewProps {
  selectedCity: CityPreset;
  reports: CommunityReportItem[];
  loadingReports: boolean;
  currentUserId: string | null;
  communityAuthError?: string | null;
  communityLoadError?: string | null;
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

interface OSMCommunityMapProps {
  selectedCity: CityPreset;
  reports: CommunityReportItem[];
  pinCoords: { lat: number; lng: number };
  setPinCoords: (coords: { lat: number; lng: number }) => void;
  selectedReportId: string | null;
  setSelectedReportId: (id: string | null) => void;
  onCorroborate: (report: CommunityReportItem) => void;
  currentUserId: string | null;
}


const OSMCommunityMap: React.FC<OSMCommunityMapProps> = ({
  selectedCity, reports, pinCoords, setPinCoords, selectedReportId,
  setSelectedReportId, onCorroborate, currentUserId,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; centerX: number; centerY: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const [size, setSize] = useState({ width: 700, height: 420 });
  const [center, setCenter] = useState({ lat: selectedCity.lat, lng: selectedCity.lng });
  const [zoom, setZoom] = useState(12);
  const [tileError, setTileError] = useState(false);

  useEffect(() => setCenter({ lat: selectedCity.lat, lng: selectedCity.lng }), [selectedCity.lat, selectedCity.lng]);
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    setSize({ width: el.clientWidth, height: el.clientHeight });
    return () => observer.disconnect();
  }, []);

  const centerWorld = projectMapCoordinate(center.lat, center.lng, zoom);
  const leftWorld = centerWorld.x - size.width / 2;
  const topWorld = centerWorld.y - size.height / 2;
  const minTileX = Math.floor(leftWorld / MAP_TILE_SIZE);
  const minTileY = Math.floor(topWorld / MAP_TILE_SIZE);
  const tileColumns = Math.ceil(size.width / MAP_TILE_SIZE) + 2;
  const tileRows = Math.ceil(size.height / MAP_TILE_SIZE) + 2;
  const tileCount = 2 ** zoom;
  const tiles: Array<{ key: string; urlX: number; y: number; left: number; top: number }> = [];
  for (let row = 0; row < tileRows; row += 1) {
    for (let col = 0; col < tileColumns; col += 1) {
      const rawX = minTileX + col;
      const y = minTileY + row;
      if (y < 0 || y >= tileCount) continue;
      const urlX = ((rawX % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}-${rawX}-${y}`,
        urlX,
        y,
        left: rawX * MAP_TILE_SIZE - leftWorld,
        top: y * MAP_TILE_SIZE - topWorld,
      });
    }
  }

  const positionFor = (lat: number, lng: number) => {
    const point = projectMapCoordinate(lat, lng, zoom);
    return { left: point.x - leftWorld, top: point.y - topWorld };
  };
  const visibleReports = reports.map((report) => ({ report, point: positionFor(report.lat, report.lng) }))
    .filter(({ point }) => point.left > -24 && point.left < size.width + 24 && point.top > -40 && point.top < size.height + 24);
  const draftPoint = positionFor(pinCoords.lat, pinCoords.lng);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('[data-map-control],button')) return;
    const current = projectMapCoordinate(center.lat, center.lng, zoom);
    dragRef.current = { x: event.clientX, y: event.clientY, centerX: current.x, centerY: current.y, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) setCenter(unprojectMapPixel(drag.centerX - dx, drag.centerY - dy, zoom));
  };
  const handlePointerUp = () => {
    if (dragRef.current?.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
    dragRef.current = null;
  };
  const handleMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) return;
    if ((event.target as HTMLElement).closest('button,[data-map-control]')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPinCoords(unprojectMapPixel(centerWorld.x + event.clientX - rect.left - size.width / 2,
      centerWorld.y + event.clientY - rect.top - size.height / 2, zoom));
  };

  return (
    <div
      ref={mapRef}
      className="relative h-full w-full overflow-hidden bg-[#e8edf0] select-none"
      role="application"
      aria-label="Interactive OpenStreetMap. Drag to pan, use plus and minus to zoom, and tap to place the observation pin."
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={handleMapClick}
      onWheel={(event) => { event.preventDefault(); setZoom((z) => Math.max(3, Math.min(18, z + (event.deltaY < 0 ? 1 : -1)))); }}
      style={{ touchAction: 'none', cursor: dragRef.current ? 'grabbing' : 'grab' }}
    >
      {tiles.map((tile) => (
        <img
          key={tile.key}
          src={`https://tile.openstreetmap.org/${zoom}/${tile.urlX}/${tile.y}.png`}
          alt=""
          draggable={false}
          className="absolute max-w-none pointer-events-none"
          style={{ width: MAP_TILE_SIZE, height: MAP_TILE_SIZE, left: tile.left, top: tile.top }}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          onError={() => setTileError(true)}
        />
      ))}
      {visibleReports.map(({ report, point }) => {
        const color = getSeverityPinColor(report.severity).bg;
        return (
          <button
            key={report.id}
            type="button"
            title={`${report.areaName}: ${getCategoryLabel(report.category)}`}
            aria-label={`View ${getCategoryLabel(report.category)} report at ${report.areaName}`}
            data-map-control="marker"
            onClick={(event) => { event.stopPropagation(); setSelectedReportId(selectedReportId === report.id ? null : report.id); }}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-lg w-5 h-5 focus:outline-none focus:ring-2 focus:ring-slate-900"
            style={{ left: point.left, top: point.top, backgroundColor: color }}
          />
        );
      })}
      <div className="absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ left: draftPoint.left, top: draftPoint.top }}>
        <div className="w-5 h-5 rounded-full bg-slate-950 border-[3px] border-white shadow-lg" />
      </div>
      {selectedReportId && (() => {
        const report = reports.find((item) => item.id === selectedReportId);
        if (!report) return null;
        const point = positionFor(report.lat, report.lng);
        return (
          <div data-map-control className="absolute z-30 w-64 max-w-[calc(100%-1rem)] bg-white rounded-lg border border-slate-200 shadow-xl p-3" style={{ left: Math.max(8, Math.min(size.width - 272, point.left + 12)), top: Math.max(8, Math.min(size.height - 190, point.top - 12)) }} onClick={(event) => event.stopPropagation()}>
            <button className="absolute right-2 top-1 text-slate-400" onClick={() => setSelectedReportId(null)} aria-label="Close report details">×</button>
            <div className="pr-5 text-xs font-semibold text-slate-900">{report.areaName}</div>
            <div className="mt-1 text-[11px] text-slate-500">{getCategoryLabel(report.category)} · {report.severity} · {report.verificationStatus}</div>
            <p className="mt-2 text-xs text-slate-700 leading-snug">{report.description}</p>
            <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>{report.corroborationCount} observation(s)</span>
              {report.isPublic && currentUserId && currentUserId !== report.uid && (
                <button type="button" onClick={() => onCorroborate(report)} className="text-[#0D6E6E] font-semibold hover:underline">Corroborate</button>
              )}
            </div>
          </div>
        );
      })()}
      <div data-map-control className="absolute z-30 right-3 top-3 flex flex-col overflow-hidden rounded-lg border border-slate-300 shadow bg-white">
        <button type="button" className="w-9 h-9 text-lg font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setZoom((z) => Math.min(18, z + 1))} aria-label="Zoom in">+</button>
        <button type="button" className="w-9 h-9 border-t border-slate-200 text-lg font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setZoom((z) => Math.max(3, z - 1))} aria-label="Zoom out">−</button>
      </div>
      {tileError && (
        <div className="absolute z-30 left-2 right-14 bottom-9 rounded bg-amber-50 border border-amber-200 px-2 py-1.5 text-[11px] text-amber-900 shadow">
          Some map tiles could not load. Check your connection or open{' '}
          <a href={`https://www.openstreetmap.org/?mlat=${pinCoords.lat}&mlon=${pinCoords.lng}#map=${zoom}/${pinCoords.lat}/${pinCoords.lng}`} target="_blank" rel="noopener noreferrer" className="underline font-semibold">OpenStreetMap</a>.
        </div>
      )}
      <div data-map-control className="absolute z-30 left-2 bottom-2 rounded bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">© OpenStreetMap contributors</a></div>
    </div>
  );
};

export const CommunityAirView: React.FC<CommunityAirViewProps> = ({
  selectedCity,
  reports,
  loadingReports,
  currentUserId,
  communityAuthError = null,
  communityLoadError = null,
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

  useEffect(() => {
    setPinCoords({ lat: selectedCity.lat, lng: selectedCity.lng });
  }, [selectedCity.lat, selectedCity.lng]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        text: 'Observation published to the shared Community Air Network as unverified citizen data. Other guests can independently corroborate it.',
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
            Log visible smoke, open waste burning, construction dust, or unusual odours. Shared reports appear for other residents and can be independently corroborated.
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

      {communityLoadError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Shared community reports are temporarily unavailable: {communityLoadError}
        </div>
      )}

      {/* Map + Log Observation Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive OpenStreetMap */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-medium text-slate-900">Interactive Community Map · {selectedCity.name}</span>
            <span className="font-mono tabular-nums text-slate-500">Tap map to place pin ({pinCoords.lat.toFixed(4)}, {pinCoords.lng.toFixed(4)})</span>
          </div>

          <div className="h-[420px] w-full relative bg-slate-100">
            <OSMCommunityMap
              selectedCity={selectedCity}
              reports={filteredReports.filter((report) => report.isPublic)}
              pinCoords={pinCoords}
              setPinCoords={setPinCoords}
              selectedReportId={selectedReportId}
              setSelectedReportId={setSelectedReportId}
              onCorroborate={(report) => void handleCorroborateClick(report)}
              currentUserId={currentUserId}
            />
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
                Pin exact coordinates and record factual local conditions. Guest mode stays account-free: your report is published to the shared community feed using an anonymous Firebase session.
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

            {communityAuthError && (
              <p className="text-xs leading-relaxed text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{communityAuthError}</p>
            )}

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
              disabled={submitting || !currentUserId}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors disabled:opacity-50"
            >
              {submitting
                ? 'Publishing observation...'
                : currentUserId ? 'Publish community observation' : communityAuthError ? 'Guest publishing unavailable' : 'Preparing guest session...'}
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
              No shared observations yet. Be the first to publish a factual report.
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
                      {!r.isPublic ? (
                        <span className="text-slate-400">This device only</span>
                      ) : currentUserId === r.uid ? (
                        <span className="text-slate-400">Your report</span>
                      ) : !currentUserId ? (
                        <span className="text-slate-400">Guest session starting</span>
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
