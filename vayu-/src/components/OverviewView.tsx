import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ChevronDown, ChevronUp, LocateFixed, RefreshCw } from 'lucide-react';
import type { AirIntelligenceData, AirshiftComparison, CityPreset } from '../types/vayu';
import { CITY_PRESETS, getAqiTone } from '../lib/presets';
import { HistoricalAirTrendChart } from './HistoricalAirTrendChart';

interface OverviewViewProps {
  environment: AirIntelligenceData | null;
  loadingEnv: boolean;
  envError: string | null;
  comparison: AirshiftComparison | null;
  selectedCity: CityPreset;
  onSelectCity: (city: CityPreset) => void;
  onUseGps: () => void;
  gpsLoading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: 'your-day' | 'airshift' | 'home-guard' | 'community') => void;
}

const HERO_IMAGE_URL = '/src/assets/images/vayu_skyline_atmosphere_1795269924069.jpg';

export const OverviewView: React.FC<OverviewViewProps> = ({
  environment,
  loadingEnv,
  envError,
  comparison,
  selectedCity,
  onSelectCity,
  onUseGps,
  gpsLoading,
  onRefresh,
  onNavigate,
}) => {
  const [showConfidenceDetails, setShowConfidenceDetails] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const tone = environment ? getAqiTone(environment.status) : getAqiTone('Moderate');

  const historicalPm25Avg =
    environment && environment.historical24h && environment.historical24h.length > 0
      ? (() => {
          const validPts = environment.historical24h.filter((pt) => pt.pm25 !== null);
          if (validPts.length === 0) return null;
          return Number(
            (validPts.reduce((sum, pt) => sum + (pt.pm25 as number), 0) / validPts.length).toFixed(1)
          );
        })()
      : null;

  return (
    <div className="space-y-8">
      {/* Location & Live Data Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="city-select" className="text-xs font-medium text-slate-500">
            Location
          </label>
          <select
            id="city-select"
            value={selectedCity.id}
            onChange={(e) => {
              const found = CITY_PRESETS.find((c) => c.id === e.target.value);
              if (found) onSelectCity(found);
            }}
            className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-medium text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E]"
          >
            {CITY_PRESETS.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}, {city.region}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onUseGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[#0D6E6E]" />
            <span>{gpsLoading ? 'Locating...' : 'Use my location'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loadingEnv}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingEnv ? 'animate-spin' : ''}`} />
          <span>Refresh readings</span>
        </button>
      </div>

      {envError && (
        <div className="bg-white border border-red-200 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-red-800">Unable to load live environmental data</p>
            <p className="text-xs text-slate-600 mt-1">{envError}</p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Focal Anchor Hero Split: Immediate First-10-Seconds Clarity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 md:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">Your Air Intelligence</span>
              <span aria-hidden="true">·</span>
              <span>{environment?.city ?? selectedCity.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {environment
                  ? `${environment.lat.toFixed(2)}°N, ${environment.lng.toFixed(2)}°E`
                  : `${selectedCity.lat.toFixed(2)}°N, ${selectedCity.lng.toFixed(2)}°E`}
              </span>
            </div>

            {loadingEnv && !environment ? (
              <div className="mt-6 space-y-4">
                <div className="h-16 w-44 bg-slate-200/80 rounded animate-pulse" />
                <div className="h-8 w-3/4 bg-slate-100 rounded animate-pulse" />
                <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
              </div>
            ) : environment ? (
              <>
                <div className="mt-5 flex flex-wrap items-baseline gap-5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-5xl md:text-6xl font-mono font-semibold tracking-tight text-slate-900 tabular-nums">
                      {environment.aqi}
                    </span>
                    <span className="text-sm font-medium text-slate-500">
                    {environment.cpcbAqi !== null ? 'CPCB AQI' : 'US AQI'}
                  </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-lg font-semibold ${tone.text}`}>
                      {environment.status}
                    </span>
                    <span className="text-xs text-slate-400" aria-hidden="true">/</span>
                    <span className="text-xs text-slate-600">
                      Dominant: <strong className="font-mono">{environment.dominantPollutant}</strong>
                    </span>
                  </div>
                </div>

                {/* Today's Environmental Priority */}
                <div className="mt-6 pt-6 border-t border-slate-100">
                  <p className="text-xs font-medium text-slate-500">
                    Today&apos;s environmental priority
                  </p>
                  <h1 className="mt-1.5 text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 leading-snug">
                    {environment.priorityHeadline}
                  </h1>
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-2xl">
                    {environment.priorityDetail}
                  </p>
                </div>
              </>
            ) : null}
          </div>

          {/* Data Provenance Layer (B01 — no fake score) */}
          {environment && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    Data Reliability: {environment.confidence.level}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{environment.confidence.readingType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">~{environment.provenance.distanceToGridKm} km from grid</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{environment.provenance.validChannels}/{environment.provenance.totalChannels} channels</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfidenceDetails((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0D6E6E] hover:text-[#0A5656] whitespace-nowrap shrink-0"
                >
                  <span>{showConfidenceDetails ? 'Hide provenance' : 'Inspect provenance'}</span>
                  {showConfidenceDetails ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showConfidenceDetails && (
                <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400">Source:</span>{' '}
                    <span className="text-slate-800 font-medium">{environment.provenance.source}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Grid centroid:</span>{' '}
                    <span className="font-mono tabular-nums text-slate-800">
                      {environment.provenance.gridLat.toFixed(3)}°, {environment.provenance.gridLng.toFixed(3)}°
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Observation time:</span>{' '}
                    <span className="font-mono tabular-nums text-slate-800">
                      {environment.provenance.observationTimestamp ?? 'Unavailable'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Grid resolution:</span>{' '}
                    <span className="font-mono tabular-nums text-slate-800">
                      {environment.provenance.gridResolutionDeg}°
                    </span>
                  </div>
                  <div className="sm:col-span-2 text-slate-600 leading-relaxed">
                    <span className="text-slate-800 font-medium">Spatial honesty note:</span>{' '}
                    {environment.provenance.honestyNote}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Atmospheric Context Media + Live Pollutant Matrix */}
        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[340px] flex flex-col justify-between">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE_URL}
              alt={`Atmospheric horizon and urban tree canopy representing air quality conditions in ${selectedCity.name}`}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-[#0D6E6E]/70 to-slate-900" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/25" />

          <div className="relative z-10 p-6 flex items-center justify-between text-xs text-slate-200">
            <span className="font-medium tracking-wide">
              Every breath has a context.
            </span>
            {environment && (
              <span className="font-mono tabular-nums">
                {environment.weather.temperature}°C · {environment.weather.humidity}% RH · {environment.weather.windSpeed} km/h
              </span>
            )}
          </div>

          <div className="relative z-10 p-6 space-y-4">
            <div className="text-xs text-slate-300">
              Live atmospheric composition ({environment?.weather.weatherLabel ?? 'Updating'})
            </div>

            <div className="grid grid-cols-3 gap-x-4 gap-y-4 border-t border-white/15 pt-4">
              <div>
                <div className="text-[11px] text-slate-300">PM2.5 Now</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-white tabular-nums">
                  {environment?.current.pm25 ?? '—'}
                  {environment?.current.pm25 != null && <span className="text-[11px] font-normal text-slate-300 ml-1">µg/m³</span>}
                </div>
                {historicalPm25Avg !== null && (
                  <a
                    href="#historical-pm25-trend"
                    className="text-[10px] font-mono text-slate-300 hover:text-white underline decoration-white/30 tabular-nums"
                  >
                    24h avg {historicalPm25Avg}
                  </a>
                )}
              </div>
              <div>
                <div className="text-[11px] text-slate-300">PM10</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-white tabular-nums">
                  {environment?.current.pm10 ?? '—'}
                  {environment?.current.pm10 != null && <span className="text-[11px] font-normal text-slate-300 ml-1">µg/m³</span>}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-300">NO₂</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-white tabular-nums">
                  {environment?.current.no2 ?? '—'}
                  {environment?.current.no2 != null && <span className="text-[11px] font-normal text-slate-300 ml-1">µg/m³</span>}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-300">O₃</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-white tabular-nums">
                  {environment?.current.o3 ?? '—'}
                  {environment?.current.o3 != null && <span className="text-[11px] font-normal text-slate-300 ml-1">µg/m³</span>}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-300">CO</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-white tabular-nums">
                  {environment?.current.co ?? '—'}
                  {environment?.current.co != null && <span className="text-[11px] font-normal text-slate-300 ml-1">µg/m³</span>}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-300">Cleanest today</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-emerald-300 tabular-nums">
                  {environment ? environment.cleanestWindow.label.split(' – ')[0] : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Prominent Decision Pillars: YOUR DAY | AIRSHIFT | HOME GUARD */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <button
          type="button"
          onClick={() => onNavigate('your-day')}
          className="text-left bg-white border border-slate-200 rounded-xl p-6 hover:border-[#0D6E6E]/50 transition-colors flex flex-col justify-between group"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">01. Personal Exposure</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">Your Day</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Map your daily schedule against today&apos;s real hourly PM2.5 curve to spot high-exposure overlaps before you step out.
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-[#0D6E6E]">
            <span>Personalised daily plan</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('airshift')}
          className="text-left bg-white border border-[#0D6E6E]/40 rounded-xl p-6 hover:border-[#0D6E6E] transition-colors flex flex-col justify-between group"
        >
          <div>
            <p className="text-xs font-semibold text-[#0D6E6E]">02. Core Decision Engine</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">AirShift</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Compare your current routine against commute, timing, and indoor alternatives—with personal exposure and emissions calculated separately.
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#0D6E6E]">
            <span>Compare alternative routines</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('home-guard')}
          className="text-left bg-white border border-slate-200 rounded-xl p-6 hover:border-[#0D6E6E]/50 transition-colors flex flex-col justify-between group"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">03. Indoor Intelligence</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">Home Guard</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Find out whether to open windows right now, identify cooking and dust sources, and schedule safe cross-ventilation.
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-[#0D6E6E]">
            <span>Improve indoor air conditions</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>
      </section>

      {/* Your Biggest Opportunity Today */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5 max-w-3xl">
          <p className="text-xs font-semibold text-[#0D6E6E]">
            Your biggest opportunity today
          </p>
          <h2 className="text-xl font-semibold text-slate-900">
            {comparison
              ? comparison.biggestOpportunity.headline
              : 'Evaluating your highest-impact routine adjustment...'}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {comparison
              ? comparison.biggestOpportunity.detail
              : 'VAYU analyses your commute distance, activity timings, and today’s hourly particulate forecast.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('airshift')}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
        >
          Explore Alternative
        </button>
      </section>

      {/* 24-Hour Historical Air Quality Trend (Past 24 Hours) */}
      <HistoricalAirTrendChart environment={environment} loading={loadingEnv} />

      {/* 24-Hour Air Quality Forecast Trajectory (Live Data Proof) */}
      {environment && environment.hourly.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                24-Hour Forecast Particulate &amp; AQI Trajectory
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Actual recent observations and hourly forecast for {environment.city} · Cleanest window:{' '}
                <span className="font-mono text-slate-800">{environment.cleanestWindow.label}</span> (avg PM2.5{' '}
                <span className="font-mono tabular-nums">{environment.cleanestWindow.avgPm25} µg/m³</span>) · Peak:{' '}
                <span className="font-mono text-slate-800">{environment.peakWindow.label}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="text-xs font-medium text-[#0D6E6E] hover:text-[#0A5656] whitespace-nowrap"
            >
              View Community Air Network →
            </button>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={environment.hourly} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="pm25Fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D6E6E" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0D6E6E" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E2E8F0' }}
                  interval={2}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    if (name === 'pm25') return [`${value} µg/m³`, 'PM2.5'];
                    if (name === 'aqi') return [String(value), 'US AQI'];
                    return [String(value), String(name)];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="aqi"
                  stroke="#0D6E6E"
                  strokeWidth={2}
                  fill="url(#pm25Fill)"
                  name="aqi"
                />
                <Area
                  type="monotone"
                  dataKey="pm25"
                  stroke="#C2410C"
                  strokeWidth={1.75}
                  fill="none"
                  name="pm25"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-6 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-[#0D6E6E] inline-block" /> US AQI
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-[#C2410C] inline-block" /> PM2.5 (µg/m³)
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
