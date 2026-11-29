import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Download } from 'lucide-react';
import type { AirIntelligenceData, HourlyPoint } from '../types/vayu';

type HistoricalMetric = 'pm25' | 'aqi' | 'pm10' | 'gases';

interface HistoricalAirTrendChartProps {
  environment: AirIntelligenceData | null;
  loading: boolean;
}

const METRIC_OPTIONS: { id: HistoricalMetric; label: string; unit: string }[] = [
  { id: 'pm25', label: 'PM2.5', unit: 'µg/m³' },
  { id: 'aqi', label: 'US AQI', unit: 'AQI' },
  { id: 'pm10', label: 'PM10', unit: 'µg/m³' },
  { id: 'gases', label: 'NO₂ & O₃', unit: 'µg/m³' },
];

const WHO_24H_PM25_GUIDELINE = 15;

function formatShortDateHour(isoStr: string, fallbackLabel: string): string {
  const match = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return fallbackLabel;
  const [, , month, day, hrStr] = match;
  const h = parseInt(hrStr, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${month}/${day} ${h12} ${suffix}`;
}

export const HistoricalAirTrendChart: React.FC<HistoricalAirTrendChartProps> = ({
  environment,
  loading,
}) => {
  const [metric, setMetric] = useState<HistoricalMetric>('pm25');

  const points: HourlyPoint[] = useMemo(() => {
    return environment?.historical24h ?? [];
  }, [environment]);

  const summary = useMemo(() => {
    if (points.length === 0) return null;

    const getVal = (p: HourlyPoint): number | null => {
      if (metric === 'pm25') return p.pm25;
      if (metric === 'aqi') return p.aqi;
      if (metric === 'pm10') return p.pm10;
      return p.no2;
    };

    const values = points.map(getVal).filter((v): v is number => v !== null);
    const avg = Number(
      (values.reduce((s, v) => s + v, 0) / values.length).toFixed(metric === 'aqi' ? 0 : 1)
    );

    let maxPt = points[0];
    let minPt = points[0];
    for (const p of points) {
      const v = getVal(p);
      const maxV = getVal(maxPt);
      const minV = getVal(minPt);
      if (v !== null && maxV !== null && v > maxV) maxPt = p;
      if (v !== null && minV !== null && v < minV) minPt = p;
    }

    const windowSize = Math.min(3, Math.floor(values.length / 2) || 1);
    const earlySlice = values.slice(0, windowSize);
    const recentSlice = values.slice(-windowSize);
    const earlyAvg = earlySlice.reduce((s, v) => s + v, 0) / earlySlice.length;
    const recentAvg = recentSlice.reduce((s, v) => s + v, 0) / recentSlice.length;
    const delta = Number((recentAvg - earlyAvg).toFixed(metric === 'aqi' ? 0 : 1));
    const pctChange = earlyAvg > 0 ? Math.round(((recentAvg - earlyAvg) / earlyAvg) * 100) : 0;

    let direction: 'improving' | 'worsening' | 'stable' = 'stable';
    if (pctChange <= -8) direction = 'improving';
    else if (pctChange >= 8) direction = 'worsening';

    const whoMultiple =
      metric === 'pm25' ? Number((avg / WHO_24H_PM25_GUIDELINE).toFixed(1)) : null;

    return {
      avg,
      maxVal: getVal(maxPt) ?? avg,
      maxLabel: maxPt.hourLabel,
      minVal: getVal(minPt) ?? avg,
      minLabel: minPt.hourLabel,
      delta,
      pctChange,
      direction,
      whoMultiple,
    };
  }, [points, metric]);

  const activeOption = METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0];
  const unitSuffix = metric === 'aqi' ? '' : ` ${activeOption.unit}`;

  const handleDownloadCsv = () => {
    if (!environment || points.length === 0) return;
    const headers = [
      'timestamp',
      'hour_label',
      'pm25_ug_m3',
      'pm10_ug_m3',
      'us_aqi',
      'no2_ug_m3',
      'o3_ug_m3',
      'co_ug_m3',
      'wind_kmh',
      'humidity_pct',
      'temperature_c',
    ];
    const rows = points.map((p) =>
      [
        p.time,
        p.hourLabel,
        p.pm25,
        p.pm10,
        p.aqi,
        p.no2,
        p.o3,
        p.co,
        p.windSpeed,
        p.humidity,
        p.temperature,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const slug = environment.city.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `vayu-${slug}-24h-historical-air-quality.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && points.length === 0) {
    return (
      <section
        id="historical-pm25-trend"
        className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-5"
        aria-busy="true"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="h-5 w-72 bg-slate-200/80 rounded animate-pulse" />
          <div className="h-8 w-56 bg-slate-100 rounded-lg animate-pulse" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
          ))}
        </div>
        <div className="h-[250px] w-full bg-slate-100 rounded-lg animate-pulse" />
      </section>
    );
  }

  return (
    <section
      id="historical-pm25-trend"
      className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6"
    >
      {/* Header, Metric Switcher & Export Action */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            24-Hour Historical Air Quality Trend — PM2.5 &amp; Pollutants
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Past 24 hours of observed hourly {activeOption.label} levels for{' '}
            <span className="font-medium text-slate-800">{environment?.city ?? 'selected city'}</span>
            {points.length > 0 && (
              <>
                {' '}·{' '}
                <span className="font-mono tabular-nums">
                  {formatShortDateHour(points[0].time, points[0].hourLabel)} –{' '}
                  {formatShortDateHour(points[points.length - 1].time, points[points.length - 1].hourLabel)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start">
          <div
            role="tablist"
            aria-label="Select historical air quality metric"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
          >
            {METRIC_OPTIONS.map((opt) => {
              const active = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMetric(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={points.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[#0D6E6E]" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Unboxed 4-Column Summary Strip (Tabular Numerals) */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-slate-100 py-4">
          <div>
            <div className="text-xs text-slate-500">
              24h {metric === 'gases' ? 'NO₂ ' : `${activeOption.label} `}Average
            </div>
            <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
              {summary.avg}
              <span className="text-xs font-normal text-slate-500">{unitSuffix}</span>
            </div>
            {summary.whoMultiple !== null && (
              <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                {summary.whoMultiple}× WHO 24h guideline (15 µg/m³)
              </div>
            )}
          </div>

          <div>
            <div className="text-xs text-slate-500">24h Peak</div>
            <div className="mt-1 text-lg font-mono font-semibold text-[#C2410C] tabular-nums">
              {summary.maxVal}
              <span className="text-xs font-normal text-slate-500">{unitSuffix}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
              at {summary.maxLabel}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">24h Low</div>
            <div className="mt-1 text-lg font-mono font-semibold text-[#15803D] tabular-nums">
              {summary.minVal}
              <span className="text-xs font-normal text-slate-500">{unitSuffix}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
              at {summary.minLabel}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">24h Trend Direction</div>
            <div
              className={`mt-1 inline-flex items-center gap-1 text-sm font-semibold ${
                summary.direction === 'improving'
                  ? 'text-[#15803D]'
                  : summary.direction === 'worsening'
                  ? 'text-[#C2410C]'
                  : 'text-slate-800'
              }`}
            >
              {summary.direction === 'improving' && <ArrowDownRight className="w-4 h-4" />}
              {summary.direction === 'worsening' && <ArrowUpRight className="w-4 h-4" />}
              {summary.direction === 'stable' && <ArrowRight className="w-4 h-4" />}
              <span className="capitalize">{summary.direction}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
              {summary.delta > 0 ? `+${summary.delta}` : summary.delta}
              {unitSuffix} ({summary.pctChange > 0 ? `+${summary.pctChange}%` : `${summary.pctChange}%`})
            </div>
          </div>
        </div>
      )}

      {/* Historical Chart */}
      {points.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500">
          Historical 24-hour readings are unavailable for this location right now.
        </div>
      ) : (
        <>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {metric === 'gases' ? (
                <LineChart data={points} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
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
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as HourlyPoint;
                      return (
                        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-xs shadow-xs space-y-1">
                          <div className="font-mono font-semibold text-slate-900">
                            {formatShortDateHour(pt.time, pt.hourLabel)}
                          </div>
                          <div className="font-mono tabular-nums text-slate-700">
                            NO₂: <strong className="text-[#0D6E6E]">{pt.no2} µg/m³</strong> · O₃:{' '}
                            <strong className="text-[#B45309]">{pt.o3} µg/m³</strong>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            Wind {pt.windSpeed} km/h · Humidity {pt.humidity}% · {pt.temperature}°C
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="no2"
                    stroke="#0D6E6E"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    name="NO₂"
                  />
                  <Line
                    type="monotone"
                    dataKey="o3"
                    stroke="#B45309"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    name="O₃"
                  />
                </LineChart>
              ) : (
                <AreaChart data={points} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="histTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={metric === 'pm25' ? '#C2410C' : '#0D6E6E'}
                        stopOpacity={0.22}
                      />
                      <stop
                        offset="95%"
                        stopColor={metric === 'pm25' ? '#C2410C' : '#0D6E6E'}
                        stopOpacity={0.01}
                      />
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
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as HourlyPoint;
                      const val = metric === 'pm25' ? pt.pm25 : metric === 'aqi' ? pt.aqi : pt.pm10;
                      return (
                        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2.5 text-xs shadow-xs space-y-1">
                          <div className="font-mono font-semibold text-slate-900">
                            {formatShortDateHour(pt.time, pt.hourLabel)}
                          </div>
                          <div className="font-mono tabular-nums text-slate-800">
                            {activeOption.label}:{' '}
                            <strong>
                              {val}
                              {unitSuffix}
                            </strong>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            US AQI {pt.aqi} · Wind {pt.windSpeed} km/h · {pt.humidity}% RH
                          </div>
                        </div>
                      );
                    }}
                  />
                  {summary && (
                    <ReferenceLine
                      y={summary.avg}
                      stroke="#64748B"
                      strokeDasharray="4 4"
                      label={{
                        value: `24h avg ${summary.avg}${unitSuffix}`,
                        position: 'insideTopRight',
                        fill: '#64748B',
                        fontSize: 11,
                      }}
                    />
                  )}
                  {metric === 'pm25' && (
                    <ReferenceLine
                      y={WHO_24H_PM25_GUIDELINE}
                      stroke="#15803D"
                      strokeDasharray="2 3"
                      label={{
                        value: 'WHO 24h (15 µg/m³)',
                        position: 'insideBottomRight',
                        fill: '#15803D',
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey={metric}
                    stroke={metric === 'pm25' ? '#C2410C' : '#0D6E6E'}
                    strokeWidth={2}
                    fill="url(#histTrendFill)"
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-5">
              {metric === 'gases' ? (
                <>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-0.5 bg-[#0D6E6E] inline-block" /> NO₂ (µg/m³)
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 h-0.5 bg-[#B45309] inline-block" /> O₃ (µg/m³)
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`w-3 h-0.5 inline-block ${
                        metric === 'pm25' ? 'bg-[#C2410C]' : 'bg-[#0D6E6E]'
                      }`}
                    />
                    Observed {activeOption.label}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3 border-t border-dashed border-slate-500 inline-block" />
                    24h Mean
                  </span>
                  {metric === 'pm25' && (
                    <span className="inline-flex items-center gap-2">
                      <span className="w-3 border-t border-dotted border-[#15803D] inline-block" />
                      WHO 24h Guideline (15 µg/m³)
                    </span>
                  )}
                </>
              )}
            </div>
            <span>Source: {environment?.confidence.source ?? 'Open-Meteo CAMS'}</span>
          </div>
        </>
      )}
    </section>
  );
};
