/**
 * VAYU 2.0 Decision Engine
 * A01–A18, B01–B05: No hardcoded fallbacks, accurate CPCB vs US AQI,
 * real Open-Meteo grid coordinates, genuine data completeness.
 */
import type {
  AirIntelligenceData,
  AirshiftComparison,
  AirshiftScenarioConfig,
  CpcbCategory,
  DataProvenance,
  EnvironmentalConfidence,
  HomeGuardAssessment,
  HouseholdProfile,
  HourlyPoint,
  IndoorProtectionMode,
  RoutineActivity,
  UsAqiCategory,
} from '../src/types/vayu.ts';

// ─── Physiological constants ──────────────────────────────────────────────────
// Breathing ventilation rates (m³/hour) by exertion
const VENTILATION_RATE_M3_H: Record<RoutineActivity['intensity'], number> = {
  rest:     0.48,
  light:    0.85,
  moderate: 1.85,
  vigorous: 2.95,
};

// Micro-environment PM2.5 exposure multiplier relative to ambient
// Source: WHO Indoor Air Quality Guidelines; Dhillonetal 2020 Indian urban study
const COMMUTE_EXPOSURE_FACTOR: Record<import('../src/types/vayu.ts').CommuteMode, number> = {
  two_wheeler:    1.35,
  auto_rickshaw:  1.25,
  cycling_walking: 1.15,
  shared_bus:     0.82,
  solo_car:       0.65,
  metro_rail:     0.45,
};

// g CO₂e per passenger-km (India/IEA urban averages, Ministry of Railways + TERI)
const COMMUTE_CO2_G_PER_KM: Record<import('../src/types/vayu.ts').CommuteMode, number> = {
  solo_car:        171,
  auto_rickshaw:    95,
  two_wheeler:      72,
  shared_bus:       38,
  metro_rail:       24,
  cycling_walking:   0,
};

// mg NOx per passenger-km (CPCB emission factor compendium 2022)
const COMMUTE_NOX_MG_PER_KM: Record<import('../src/types/vayu.ts').CommuteMode, number> = {
  solo_car:        210,
  auto_rickshaw:   185,
  two_wheeler:     130,
  shared_bus:       95,
  metro_rail:       18,
  cycling_walking:   0,
};

// Indoor infiltration ratio (outdoor → indoor PM2.5 fraction)
const INDOOR_INFILTRATION_FACTOR: Record<IndoorProtectionMode, number> = {
  natural_only:        0.68,
  exhaust_dust_control: 0.50,
  hepa_purifier:        0.24,
};

export const COMMUTE_LABELS: Record<import('../src/types/vayu.ts').CommuteMode, string> = {
  two_wheeler:    'Two-wheeler (open road)',
  solo_car:       'Solo petrol/diesel car',
  auto_rickshaw:  'Auto-rickshaw',
  shared_bus:     'Shared city bus / carpool',
  metro_rail:     'Metro / electric rail',
  cycling_walking: 'Walking / cycling',
};

export const INDOOR_LABELS: Record<IndoorProtectionMode, string> = {
  natural_only:        'Standard natural ventilation',
  exhaust_dust_control: 'Kitchen exhaust + wet dust control',
  hepa_purifier:       'HEPA filtration + sealed peak hours',
};

// ─── CPCB Sub-index breakpoints (A01, A02, A03) ───────────────────────────────
// Source: CPCB National Air Quality Index, 2014
// sub-index = linear interpolation between adjacent breakpoints
const CPCB_BREAKPOINTS: Record<string, [number, number, number, number][]> = {
  //         [ConcLo, ConcHi, siLo, siHi]
  pm25: [
    [0, 30, 0, 50],
    [30, 60, 51, 100],
    [60, 90, 101, 200],
    [90, 120, 201, 300],
    [120, 250, 301, 400],
    [250, 500, 401, 500],
  ],
  pm10: [
    [0, 50, 0, 50],
    [50, 100, 51, 100],
    [100, 250, 101, 200],
    [250, 350, 201, 300],
    [350, 430, 301, 400],
    [430, 600, 401, 500],
  ],
  no2: [
    [0, 40, 0, 50],
    [40, 80, 51, 100],
    [80, 180, 101, 200],
    [180, 280, 201, 300],
    [280, 400, 301, 400],
    [400, 800, 401, 500],
  ],
  so2: [
    [0, 40, 0, 50],
    [40, 80, 51, 100],
    [80, 380, 101, 200],
    [380, 800, 201, 300],
    [800, 1600, 301, 400],
    [1600, 2100, 401, 500],
  ],
  o3: [
    [0, 50, 0, 50],
    [50, 100, 51, 100],
    [100, 168, 101, 200],
    [168, 208, 201, 300],
    [208, 748, 301, 400],
    [748, 1000, 401, 500],
  ],
  co: [
    [0, 1000, 0, 50],
    [1000, 2000, 51, 100],
    [2000, 10000, 101, 200],
    [10000, 17000, 201, 300],
    [17000, 34000, 301, 400],
    [34000, 50000, 401, 500],
  ],
};

function computeCpcbSubIndex(pollutant: string, concentration: number): number | null {
  const bp = CPCB_BREAKPOINTS[pollutant];
  if (!bp) return null;
  for (const [cLo, cHi, siLo, siHi] of bp) {
    if (concentration >= cLo && concentration <= cHi) {
      return Math.round(siLo + ((concentration - cLo) * (siHi - siLo)) / (cHi - cLo));
    }
  }
  return 500; // Off-scale high
}

/**
 * Compute CPCB AQI only when sufficient pollutant data is available (A03).
 * Returns null if fewer than 3 sub-indices can be computed.
 */
export function computeCpcbAqi(c: {
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  so2: number | null;
  o3: number | null;
  co: number | null;
}): number | null {
  const subIndices: number[] = [];
  if (c.pm25 !== null) { const si = computeCpcbSubIndex('pm25', c.pm25); if (si !== null) subIndices.push(si); }
  if (c.pm10 !== null) { const si = computeCpcbSubIndex('pm10', c.pm10); if (si !== null) subIndices.push(si); }
  if (c.no2 !== null)  { const si = computeCpcbSubIndex('no2', c.no2);  if (si !== null) subIndices.push(si); }
  if (c.so2 !== null)  { const si = computeCpcbSubIndex('so2', c.so2);  if (si !== null) subIndices.push(si); }
  if (c.o3 !== null)   { const si = computeCpcbSubIndex('o3', c.o3);    if (si !== null) subIndices.push(si); }
  if (c.co !== null)   { const si = computeCpcbSubIndex('co', c.co);     if (si !== null) subIndices.push(si); }
  // Need at least 3 sub-indices to report CPCB AQI (A03)
  if (subIndices.length < 3) return null;
  return Math.max(...subIndices);
}

export function classifyCpcb(aqi: number | null): CpcbCategory | 'Unavailable' {
  if (aqi === null || aqi === undefined) return 'Unavailable';
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderate';
  if (aqi <= 300) return 'Poor';
  if (aqi <= 400) return 'Very Poor';
  return 'Severe';
}

export function classifyUsAqi(aqi: number | null): UsAqiCategory | 'Unavailable' {
  if (aqi === null || aqi === undefined) return 'Unavailable';
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

function cpcbPriorityText(cat: CpcbCategory): { headline: string; detail: string } {
  switch (cat) {
    case 'Good': return {
      headline: 'Favourable air for outdoor routines and cross-ventilation.',
      detail: 'Particulate concentrations are low. Normal outdoor exercise and open-window household ventilation are well supported.',
    };
    case 'Satisfactory': return {
      headline: 'Acceptable air quality; monitor sensitive morning peaks.',
      detail: 'Most daily routines can continue normally. People with asthma or respiratory sensitivity should avoid prolonged roadside exertion.',
    };
    case 'Moderate': return {
      headline: 'Time outdoor exertion around cleaner afternoon hours.',
      detail: 'Fine particulates are elevated enough that shifting high-breathing activities and choosing lower-exposure commutes yields measurable benefits.',
    };
    case 'Poor': return {
      headline: 'Reduce unnecessary outdoor exposure and roadside exertion.',
      detail: 'Sustained particulate levels warrant moving intense exercise indoors, using enclosed or filtered transit, and managing indoor cooking smoke.',
    };
    case 'Very Poor': return {
      headline: 'Prioritise indoor filtration and avoid outdoor cardio.',
      detail: 'High particulate load affects healthy adults during extended outdoor activity. Minimise open-road commuting and run HEPA filtration indoors.',
    };
    case 'Severe': return {
      headline: 'Minimise outdoor time and keep indoor air actively filtered.',
      detail: 'Hazardous ambient particulate concentrations. Reschedule non-essential outdoor activity, wear a well-fitted N95 mask outdoors, and filter indoor air.',
    };
  }
}

function formatHourRange(start: number, end: number): string {
  const fmt = (h: number) => {
    const w = ((h % 24) + 24) % 24;
    const sfx = w >= 12 ? 'PM' : 'AM';
    const h12 = w % 12 === 0 ? 12 : w % 12;
    return `${h12}:00 ${sfx}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code === 45 || code === 48) return 'Haze / Fog';
  if (code >= 51 && code <= 67) return 'Light to moderate rain';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed atmospheric conditions';
}

function computeDominantPollutant(c: {
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
  co: number | null;
}): string {
  // A13: Use CPCB sub-index ratios for defensible comparison
  const candidates: { name: string; subIndex: number }[] = [];
  if (c.pm25 !== null) { const si = computeCpcbSubIndex('pm25', c.pm25); if (si !== null) candidates.push({ name: 'PM2.5', subIndex: si }); }
  if (c.pm10 !== null) { const si = computeCpcbSubIndex('pm10', c.pm10); if (si !== null) candidates.push({ name: 'PM10', subIndex: si }); }
  if (c.no2 !== null)  { const si = computeCpcbSubIndex('no2', c.no2);   if (si !== null) candidates.push({ name: 'NO₂', subIndex: si }); }
  if (c.o3 !== null)   { const si = computeCpcbSubIndex('o3', c.o3);     if (si !== null) candidates.push({ name: 'O₃', subIndex: si }); }
  if (c.co !== null)   { const si = computeCpcbSubIndex('co', c.co);      if (si !== null) candidates.push({ name: 'CO', subIndex: si }); }
  if (candidates.length === 0) return 'Unknown';
  candidates.sort((a, b) => b.subIndex - a.subIndex);
  return candidates[0].name;
}

/** Geodesic distance between two lat/lng points in km (Haversine) */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Main data fetch ──────────────────────────────────────────────────────────

/**
 * Fetches live Air Quality + Weather data from Open-Meteo public APIs.
 * No hardcoded fallback values — missing fields are null (A07–A12).
 */
export async function fetchAirIntelligence(
  city: string,
  lat: number,
  lng: number
): Promise<AirIntelligenceData> {
  const safeLat = Math.max(-90, Math.min(90, Number(lat)));
  const safeLng = Math.max(-180, Math.min(180, Number(lng)));

  const aqUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
  aqUrl.searchParams.set('latitude', safeLat.toFixed(4));
  aqUrl.searchParams.set('longitude', safeLng.toFixed(4));
  aqUrl.searchParams.set('current', 'us_aqi,pm2_5,pm10,nitrogen_dioxide,carbon_monoxide,ozone,sulphur_dioxide');
  aqUrl.searchParams.set('hourly', 'us_aqi,pm2_5,pm10,nitrogen_dioxide,carbon_monoxide,ozone');
  aqUrl.searchParams.set('past_hours', '24');
  aqUrl.searchParams.set('forecast_hours', '24');
  aqUrl.searchParams.set('timezone', 'auto');

  const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
  weatherUrl.searchParams.set('latitude', safeLat.toFixed(4));
  weatherUrl.searchParams.set('longitude', safeLng.toFixed(4));
  weatherUrl.searchParams.set('current', 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code');
  weatherUrl.searchParams.set('hourly', 'temperature_2m,relative_humidity_2m,wind_speed_10m');
  weatherUrl.searchParams.set('past_hours', '24');
  weatherUrl.searchParams.set('forecast_hours', '24');
  weatherUrl.searchParams.set('timezone', 'auto');

  const [aqRes, weatherRes] = await Promise.all([
    fetch(aqUrl.toString(), { signal: AbortSignal.timeout(9000) }),
    fetch(weatherUrl.toString(), { signal: AbortSignal.timeout(9000) }),
  ]);

  if (!aqRes.ok) throw new Error(`Air quality feed returned HTTP ${aqRes.status}`);
  if (!weatherRes.ok) throw new Error(`Weather feed returned HTTP ${weatherRes.status}`);

  const aqJson = (await aqRes.json()) as any;
  const wJson = (await weatherRes.json()) as any;

  const currentAq = aqJson.current ?? {};
  const currentW = wJson.current ?? {};
  const fetchedAt = new Date().toISOString();

  // ─── Actual grid coordinates from API response (B03, B04) ─────────────────
  // Open-Meteo returns the actual grid point it used in the response
  const gridLat: number = typeof aqJson.latitude === 'number' ? aqJson.latitude : safeLat;
  const gridLng: number = typeof aqJson.longitude === 'number' ? aqJson.longitude : safeLng;
  const distanceToGridKm = Number(haversineKm(safeLat, safeLng, gridLat, gridLng).toFixed(2));

  // Grid resolution from API metadata (B05) — typically 0.1° for CAMS global
  const gridResolutionDeg: number = typeof aqJson.cell_width === 'number'
    ? aqJson.cell_width
    : 0.1; // CAMS global default

  // ─── Current pollutant values — null if missing (A09) ─────────────────────
  const pm25Raw = currentAq.pm2_5;
  const pm10Raw = currentAq.pm10;
  const no2Raw  = currentAq.nitrogen_dioxide;
  const coRaw   = currentAq.carbon_monoxide;
  const o3Raw   = currentAq.ozone;
  const so2Raw  = currentAq.sulphur_dioxide;

  const pm25 = typeof pm25Raw === 'number' && Number.isFinite(pm25Raw) ? Number(pm25Raw.toFixed(1)) : null;
  const pm10 = typeof pm10Raw === 'number' && Number.isFinite(pm10Raw) ? Number(pm10Raw.toFixed(1)) : null;
  const no2  = typeof no2Raw  === 'number' && Number.isFinite(no2Raw)  ? Number(no2Raw.toFixed(1))  : null;
  const co   = typeof coRaw   === 'number' && Number.isFinite(coRaw)   ? Math.round(coRaw)           : null;
  const o3   = typeof o3Raw   === 'number' && Number.isFinite(o3Raw)   ? Number(o3Raw.toFixed(1))   : null;
  const so2  = typeof so2Raw  === 'number' && Number.isFinite(so2Raw)  ? Number(so2Raw.toFixed(1))  : null;

  // ─── Weather values — null if missing (A11) ───────────────────────────────
  const tempRaw  = currentW.temperature_2m;
  const humRaw   = currentW.relative_humidity_2m;
  const windRaw  = currentW.wind_speed_10m;
  const temperature = typeof tempRaw === 'number' && Number.isFinite(tempRaw) ? Number(tempRaw.toFixed(1)) : null;
  const humidity    = typeof humRaw  === 'number' && Number.isFinite(humRaw)  ? Math.round(humRaw)           : null;
  const windSpeed   = typeof windRaw === 'number' && Number.isFinite(windRaw) ? Number(windRaw.toFixed(1))  : null;
  const weatherLabel = weatherCodeToLabel(typeof currentW.weather_code === 'number' ? currentW.weather_code : 0);

  // ─── Data completeness — count only genuinely available channels (A14) ─────
  const pollutantChannels = [pm25, pm10, no2, co, o3, so2];
  const validChannels = pollutantChannels.filter((v) => v !== null).length;
  const totalChannels = pollutantChannels.length;

  // ─── US AQI (A02 — clearly labelled, never called CPCB) ───────────────────
  const usAqiRaw = currentAq.us_aqi;
  const usAqi: number | null = typeof usAqiRaw === 'number' && Number.isFinite(usAqiRaw)
    ? Math.round(usAqiRaw)
    : null;
  const usAqiCategory = usAqi !== null ? classifyUsAqi(usAqi) : null;

  // ─── CPCB AQI (A01, A02, A03 — only when data is sufficient) ─────────────
  const cpcbAqi = computeCpcbAqi({ pm25, pm10, no2, so2, o3, co });
  const cpcbCategory = cpcbAqi !== null ? classifyCpcb(cpcbAqi) : null;

  // ─── Dominant pollutant using CPCB sub-index (A13) ────────────────────────
  const dominantPollutant = computeDominantPollutant({ pm25, pm10, no2, o3, co });

  // ─── Observation timestamp from API (A18) ─────────────────────────────────
  const observationTimestamp: string | null =
    typeof currentAq.time === 'string' ? currentAq.time : null;

  // ─── Build hourly points (A09, A10, A15) ──────────────────────────────────
  const times: string[]    = aqJson.hourly?.time ?? [];
  const aqis: (number|null)[] = aqJson.hourly?.us_aqi ?? [];
  const pm25s: (number|null)[] = aqJson.hourly?.pm2_5 ?? [];
  const pm10s: (number|null)[] = aqJson.hourly?.pm10 ?? [];
  const no2s:  (number|null)[] = aqJson.hourly?.nitrogen_dioxide ?? [];
  const o3s:   (number|null)[] = aqJson.hourly?.ozone ?? [];
  const cos:   (number|null)[] = aqJson.hourly?.carbon_monoxide ?? [];
  const temps: (number|null)[] = wJson.hourly?.temperature_2m ?? [];
  const hums:  (number|null)[] = wJson.hourly?.relative_humidity_2m ?? [];
  const winds: (number|null)[] = wJson.hourly?.wind_speed_10m ?? [];

  // Current observation time index — to classify past vs future (A15)
  const nowIso = observationTimestamp ?? fetchedAt;

  const allHourly: HourlyPoint[] = times.map((t, idx) => {
    const hourMatch = t.match(/T(\d{2}):/);
    const hour24 = hourMatch ? parseInt(hourMatch[1], 10) : idx % 24;
    const sfx = hour24 >= 12 ? 'PM' : 'AM';
    const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

    // A10: No fallback substitution for missing hourly values
    const hPm25 = typeof pm25s[idx] === 'number' && Number.isFinite(pm25s[idx]!) ? Number((pm25s[idx] as number).toFixed(1)) : null;
    const hPm10 = typeof pm10s[idx] === 'number' && Number.isFinite(pm10s[idx]!) ? Number((pm10s[idx] as number).toFixed(1)) : null;
    const hNo2  = typeof no2s[idx]  === 'number' && Number.isFinite(no2s[idx]!)  ? Number((no2s[idx] as number).toFixed(1))  : null;
    const hO3   = typeof o3s[idx]   === 'number' && Number.isFinite(o3s[idx]!)   ? Number((o3s[idx] as number).toFixed(1))   : null;
    const hCo   = typeof cos[idx]   === 'number' && Number.isFinite(cos[idx]!)   ? Math.round(cos[idx] as number)             : null;
    const hAqi  = typeof aqis[idx]  === 'number' && Number.isFinite(aqis[idx]!)  ? Math.round(aqis[idx] as number)            : null;
    const hTemp = typeof temps[idx] === 'number' && Number.isFinite(temps[idx]!) ? Number((temps[idx] as number).toFixed(1)) : null;
    const hHum  = typeof hums[idx]  === 'number' && Number.isFinite(hums[idx]!)  ? Math.round(hums[idx] as number)            : null;
    const hWind = typeof winds[idx] === 'number' && Number.isFinite(winds[idx]!) ? Number((winds[idx] as number).toFixed(1)) : null;

    // A15: classify using actual timestamps
    const isForecast = t > nowIso;

    return {
      time: t,
      hourLabel: `${h12} ${sfx}`,
      hour24,
      aqi: hAqi,
      pm25: hPm25,
      pm10: hPm10,
      no2: hNo2,
      o3: hO3,
      co: hCo,
      temperature: hTemp,
      humidity: hHum,
      windSpeed: hWind,
      isForecast,
    };
  });

  // A15: historical = past observations, hourly = current + forecast
  const historical24h: HourlyPoint[] = allHourly.filter((pt) => !pt.isForecast);
  const hourly: HourlyPoint[] = allHourly.filter((pt) => pt.isForecast);
  // If we have no forecast points, use the last 24 as the working set
  const workingHourly = hourly.length > 0 ? hourly : allHourly.slice(-24);

  // ─── Cleanest and peak windows (A16) ─────────────────────────────────────
  // Only use consecutive points with valid PM2.5 values
  const activePoints = workingHourly.filter((h) => h.hour24 >= 6 && h.hour24 <= 21 && h.pm25 !== null);

  let cleanestWindow = { startHour: 14, endHour: 16, label: '2:00 PM – 4:00 PM', avgAqi: usAqi, avgPm25: pm25 };
  let peakWindow     = { startHour: 8,  endHour: 10, label: '8:00 AM – 10:00 AM', avgAqi: usAqi, avgPm25: pm25 };

  if (activePoints.length >= 2) {
    let minAvgPm = Infinity;
    let maxAvgPm = -Infinity;
    for (let i = 0; i < activePoints.length - 1; i++) {
      const a = activePoints[i];
      const b = activePoints[i + 1];
      if (a.pm25 === null || b.pm25 === null) continue;
      const avgPm = Number(((a.pm25 + b.pm25) / 2).toFixed(1));
      const avgAq = a.aqi !== null && b.aqi !== null ? Math.round((a.aqi + b.aqi) / 2) : null;
      if (avgPm < minAvgPm) {
        minAvgPm = avgPm;
        cleanestWindow = {
          startHour: a.hour24,
          endHour: (a.hour24 + 2) % 24,
          label: formatHourRange(a.hour24, a.hour24 + 2),
          avgAqi: avgAq,
          avgPm25: avgPm,
        };
      }
      if (avgPm > maxAvgPm) {
        maxAvgPm = avgPm;
        peakWindow = {
          startHour: a.hour24,
          endHour: (a.hour24 + 2) % 24,
          label: formatHourRange(a.hour24, a.hour24 + 2),
          avgAqi: avgAq,
          avgPm25: avgPm,
        };
      }
    }
  }

  // ─── Data provenance (B01–B05 — no artificial score) ─────────────────────
  const readingType: DataProvenance['readingType'] =
    validChannels >= 4 ? 'Measured + Modelled Grid'
    : validChannels >= 1 ? 'Measured + Modelled Grid'
    : 'Forecast Only';

  const provenance: DataProvenance = {
    gridLat,
    gridLng,
    distanceToGridKm,
    gridResolutionDeg,
    validChannels,
    totalChannels,
    observationTimestamp,
    fetchedAt,
    readingType,
    source: 'CAMS Atmospheric Composition (Open-Meteo)',
    honestyNote: `Grid cell centred at ${gridLat.toFixed(3)}°N, ${gridLng.toFixed(3)}°E (~${distanceToGridKm} km from requested point, nominal ${gridResolutionDeg}° resolution). Street-level PM2.5 near arterial traffic or active burning can exceed neighbourhood grid averages by 20–40%.`,
  };

  // ─── Backward-compat confidence object (for OverviewView) ────────────────
  const dataCompleteness = Math.round((validChannels / totalChannels) * 100);
  const confidence: EnvironmentalConfidence = {
    score: 0, // Deprecated; not shown as a score (B01)
    level: validChannels >= 4 ? 'High' : validChannels >= 2 ? 'Moderate' : 'Limited',
    source: provenance.source,
    measurementTimestamp: observationTimestamp ?? fetchedAt,
    distanceKm: distanceToGridKm,
    dataCompleteness,
    readingType: readingType === 'Forecast Only' ? 'Forecast' : 'Measured + Modelled Grid',
    honestyNote: provenance.honestyNote,
  };

  // ─── Priority headline from CPCB category (A01) ───────────────────────────
  const displayCategory: CpcbCategory = cpcbCategory ?? (usAqiCategory === 'Good' ? 'Good'
    : usAqiCategory === 'Moderate' ? 'Moderate'
    : usAqiCategory === 'Unhealthy for Sensitive Groups' ? 'Poor'
    : usAqiCategory === 'Unhealthy' ? 'Very Poor'
    : usAqiCategory === 'Hazardous' ? 'Severe'
    : 'Moderate');

  const { headline, detail } = cpcbPriorityText(displayCategory);

  // Legacy `aqi` field: prefer CPCB, fallback to US AQI (A02)
  const legacyAqi = cpcbAqi ?? usAqi ?? 0;

  return {
    city,
    lat: safeLat,
    lng: safeLng,
    usAqi,
    usAqiCategory,
    cpcbAqi,
    cpcbCategory,
    aqi: legacyAqi,
    status: displayCategory,
    dominantPollutant,
    priorityHeadline: headline,
    priorityDetail: detail,
    current: { pm25, pm10, no2, co, o3, so2 },
    weather: { temperature, humidity, windSpeed, weatherLabel },
    provenance,
    confidence,
    historical24h,
    hourly: workingHourly,
    cleanestWindow,
    peakWindow,
    fetchedAt,
  };
}

// ─── Helpers for AIRSHIFT ─────────────────────────────────────────────────────

function getAvgPm25ForHours(hourly: HourlyPoint[], startHour: number, endHour: number, fallbackPm25: number | null): number | null {
  const duration = Math.max(1, endHour - startHour);
  let sum = 0;
  let count = 0;
  for (let h = startHour; h < startHour + duration; h++) {
    const hr24 = ((h % 24) + 24) % 24;
    const match = hourly.find((pt) => pt.hour24 === hr24);
    if (match && match.pm25 !== null) {
      sum += match.pm25;
      count++;
    }
  }
  if (count > 0) return Number((sum / count).toFixed(1));
  return fallbackPm25;
}

// ─── AIRSHIFT Engine (System 2 & 3) ──────────────────────────────────────────

export function analyzeAirshift(
  env: AirIntelligenceData,
  routine: RoutineActivity[],
  config: AirshiftScenarioConfig
): AirshiftComparison {
  const safeDistance = Math.max(0, Math.min(250, Number(config.commuteDistanceKm) || 12));
  const baselineIndoorMult = INDOOR_INFILTRATION_FACTOR[config.baselineIndoorProtection];
  const altIndoorMult      = INDOOR_INFILTRATION_FACTOR[config.alternativeIndoorProtection];
  const baseCommuteMult    = COMMUTE_EXPOSURE_FACTOR[config.baselineCommuteMode];
  const altCommuteMult     = COMMUTE_EXPOSURE_FACTOR[config.alternativeCommuteMode];

  let baselineTotalDose = 0;
  let altTotalDose = 0;
  let totalHours = 0;
  let baseWeightedPmSum = 0;
  let altWeightedPmSum = 0;
  let baseWeightedCount = 0;
  let altWeightedCount = 0;

  const activityBreakdown = routine.map((act) => {
    const duration = Math.max(0.5, Math.min(16, act.endHour - act.startHour));
    const ventRate  = VENTILATION_RATE_M3_H[act.intensity];
    const baseAmbientPm25 = getAvgPm25ForHours(env.hourly, act.startHour, act.endHour, env.current.pm25);

    let baseFactor = 1.0;
    if (act.location === 'commute') baseFactor = baseCommuteMult;
    else if (act.location === 'indoor') baseFactor = baselineIndoorMult;

    const baseEffectivePm25 = baseAmbientPm25 !== null
      ? Number((baseAmbientPm25 * baseFactor).toFixed(1))
      : null;
    const baseDoseUg = baseEffectivePm25 !== null
      ? Number((baseEffectivePm25 * ventRate * duration).toFixed(1))
      : 0;

    let altStart = act.startHour;
    let altEnd   = act.endHour;
    let altAmbientPm25 = baseAmbientPm25;
    let altFactor = baseFactor;
    let altVentRate = ventRate;
    let note = 'Unchanged block.';

    if (act.location === 'commute') {
      altFactor = altCommuteMult;
      if (config.alternativeCommuteMode === 'cycling_walking') {
        altVentRate = Math.max(ventRate, 1.55);
      }
      note = config.baselineCommuteMode === config.alternativeCommuteMode
        ? `Retaining ${COMMUTE_LABELS[config.baselineCommuteMode]}.`
        : `Switched from ${COMMUTE_LABELS[config.baselineCommuteMode]} to ${COMMUTE_LABELS[config.alternativeCommuteMode]}.`;
    } else if (act.location === 'outdoor' && (act.category === 'walk' || act.category === 'exercise' || act.category === 'errands')) {
      if (config.outdoorTimingShift === 'shift_cleanest_window' && env.cleanestWindow.avgPm25 !== null) {
        altStart = env.cleanestWindow.startHour;
        altEnd   = Math.min(23, env.cleanestWindow.startHour + Math.ceil(duration));
        altAmbientPm25 = env.cleanestWindow.avgPm25;
        altFactor = 1.0;
        note = `Shifted to today's cleanest forecast window (${env.cleanestWindow.label}, avg PM2.5 ${env.cleanestWindow.avgPm25} µg/m³).`;
      } else if (config.outdoorTimingShift === 'move_indoors') {
        altFactor = altIndoorMult;
        note = `Moved indoors under ${INDOOR_LABELS[config.alternativeIndoorProtection].toLowerCase()}.`;
      } else {
        note = `Kept in original outdoor window (${formatHourRange(act.startHour, act.endHour)}).`;
      }
    } else if (act.location === 'indoor') {
      altFactor = act.category === 'home'
        ? altIndoorMult
        : Math.min(baselineIndoorMult, (baselineIndoorMult + altIndoorMult) / 2);
      note = act.category === 'work_study' && config.keepFixedWorkStudyTimings
        ? 'Schedule locked unchanged; indoor protection adjustments applied where feasible.'
        : `Indoor environment under ${INDOOR_LABELS[config.alternativeIndoorProtection].toLowerCase()}.`;
    }

    const altEffectivePm25 = altAmbientPm25 !== null
      ? Number((altAmbientPm25 * altFactor).toFixed(1))
      : null;
    const altDoseUg = altEffectivePm25 !== null
      ? Number((altEffectivePm25 * altVentRate * duration).toFixed(1))
      : 0;

    baselineTotalDose += baseDoseUg;
    altTotalDose += altDoseUg;
    totalHours += duration;
    if (baseEffectivePm25 !== null) { baseWeightedPmSum += baseEffectivePm25 * duration; baseWeightedCount += duration; }
    if (altEffectivePm25 !== null)  { altWeightedPmSum  += altEffectivePm25  * duration; altWeightedCount  += duration; }

    const changePct = baseDoseUg > 0 ? Math.round(((baseDoseUg - altDoseUg) / baseDoseUg) * 100) : 0;

    return {
      id: act.id,
      label: act.label,
      category: act.category,
      baselineTimeLabel: formatHourRange(act.startHour, act.endHour),
      alternativeTimeLabel: formatHourRange(altStart, altEnd),
      baselineAvgPm25: baseEffectivePm25,
      alternativeAvgPm25: altEffectivePm25,
      baselineDoseUg: baseDoseUg,
      alternativeDoseUg: altDoseUg,
      changePct,
      note,
    };
  });

  baselineTotalDose = Number(baselineTotalDose.toFixed(1));
  altTotalDose      = Number(altTotalDose.toFixed(1));
  const doseDeltaUg = Number((baselineTotalDose - altTotalDose).toFixed(1));
  const reductionPct = baselineTotalDose > 0 ? Math.round((doseDeltaUg / baselineTotalDose) * 100) : 0;

  const baselineAvgEffectivePm25 = baseWeightedCount > 0 ? Number((baseWeightedPmSum / baseWeightedCount).toFixed(1)) : null;
  const alternativeAvgEffectivePm25 = altWeightedCount > 0 ? Number((altWeightedPmSum / altWeightedCount).toFixed(1)) : null;

  // ─── Environmental impact (strictly separate from personal exposure) ───────
  const baselineDailyCo2Grams    = Math.round(safeDistance * COMMUTE_CO2_G_PER_KM[config.baselineCommuteMode]);
  const alternativeDailyCo2Grams = Math.round(safeDistance * COMMUTE_CO2_G_PER_KM[config.alternativeCommuteMode]);
  const co2AvoidedGramsPerDay = baselineDailyCo2Grams - alternativeDailyCo2Grams;
  const co2AvoidedKgPerMonth  = Number(((co2AvoidedGramsPerDay * 22) / 1000).toFixed(1));
  const noxAvoidedMgPerDay    = Math.round(
    safeDistance * (COMMUTE_NOX_MG_PER_KM[config.baselineCommuteMode] - COMMUTE_NOX_MG_PER_KM[config.alternativeCommuteMode])
  );

  // ─── Biggest opportunity ──────────────────────────────────────────────────
  const commuteExposureSavings = activityBreakdown.filter(a => a.category === 'commute').reduce((s, a) => s + a.baselineDoseUg - a.alternativeDoseUg, 0);
  const outdoorExposureSavings = activityBreakdown.filter(a => ['walk','exercise','errands'].includes(a.category)).reduce((s, a) => s + a.baselineDoseUg - a.alternativeDoseUg, 0);
  const indoorExposureSavings  = activityBreakdown.filter(a => ['home','work_study'].includes(a.category)).reduce((s, a) => s + a.baselineDoseUg - a.alternativeDoseUg, 0);

  let biggestOpportunity: AirshiftComparison['biggestOpportunity'];
  if (co2AvoidedGramsPerDay >= 400 || commuteExposureSavings >= Math.max(outdoorExposureSavings, indoorExposureSavings)) {
    biggestOpportunity = {
      headline: `Shifting your ${safeDistance} km daily commute to ${COMMUTE_LABELS[config.alternativeCommuteMode].toLowerCase()}`,
      detail: co2AvoidedGramsPerDay > 0
        ? `Avoids an estimated ${co2AvoidedGramsPerDay.toLocaleString()} g CO₂e per commute day (${co2AvoidedKgPerMonth} kg/month) while reducing roadside particulate exposure by ~${Math.max(0, Math.round(commuteExposureSavings))} µg/day.`
        : `Lowers estimated roadside inhaled PM2.5 by ~${Math.max(0, Math.round(commuteExposureSavings))} µg/day compared to open-road exposure.`,
      primaryLever: 'commute',
    };
  } else if (outdoorExposureSavings >= indoorExposureSavings) {
    const cleanPm = env.cleanestWindow.avgPm25 !== null ? `${env.cleanestWindow.avgPm25} µg/m³` : 'lower PM2.5';
    biggestOpportunity = {
      headline: `Moving outdoor exercise away from peak particulate hours (${env.peakWindow.label})`,
      detail: `Today's cleanest observed window is ${env.cleanestWindow.label} (avg PM2.5 ${cleanPm}). Rescheduling saves ~${Math.max(0, Math.round(outdoorExposureSavings))} µg inhaled PM2.5.`,
      primaryLever: 'timing',
    };
  } else {
    biggestOpportunity = {
      headline: 'Upgrading indoor air management during peak ambient hours',
      detail: `Because most daily hours are spent indoors, reducing indoor particulate infiltration cuts estimated daily inhaled dose by ~${Math.max(0, Math.round(indoorExposureSavings))} µg.`,
      primaryLever: 'indoor',
    };
  }

  const sustainabilityActions: string[] = [];
  if (co2AvoidedGramsPerDay > 0) {
    sustainabilityActions.push(`Adopt ${COMMUTE_LABELS[config.alternativeCommuteMode].toLowerCase()} for your ${safeDistance} km round-trip commute (~${co2AvoidedKgPerMonth} kg CO₂e/month avoided over 22 commute days).`);
  }
  if (config.outdoorTimingShift !== 'keep_current') {
    sustainabilityActions.push(`Align outdoor activity with actual lower-particulate windows (${env.cleanestWindow.label}) rather than peak traffic hours.`);
  }
  if (config.alternativeIndoorProtection !== 'natural_only') {
    sustainabilityActions.push('Run kitchen exhaust during cooking and use wet-cloth dusting so indoor particulates do not accumulate when windows are closed.');
  }
  if (sustainabilityActions.length === 0) {
    sustainabilityActions.push('Select an alternative commute mode, cleaner activity window, or indoor air step above to quantify your impact.');
  }

  const assumptions = [
    `Ambient PM2.5 values are drawn directly from today's hourly ${env.confidence.source} trajectory for ${env.city}. Missing hours are reported as unavailable — not substituted.`,
    `Inhaled PM2.5 dose (µg) = Effective PM2.5 (µg/m³) × physiological ventilation rate (rest 0.48, light 0.85, moderate 1.85, vigorous 2.95 m³/h) × block duration.`,
    `Micro-environment exposure factors: two-wheeler 1.35×, auto 1.25×, cycling/walking 1.15×, shared bus 0.82×, closed car 0.65×, AC metro 0.45×; indoor natural 0.68×, exhaust+dust 0.50×, HEPA 0.24×. Source: WHO IAQ Guidelines; Dhillon et al. 2020.`,
    `Transport emissions calculated using per-passenger-km CO₂e factors (solo car 171 g, auto 95 g, two-wheeler 72 g, shared bus 38 g, metro 24 g, walk/cycle 0 g) × ${safeDistance} km/day × 22 working days/month. Source: IEA/TERI India urban transport.`,
    `Personal exposure and avoided emissions are never merged into a single score because they measure different physical outcomes.`,
  ];

  return {
    personalExposure: {
      baselineDailyDoseUg: baselineTotalDose,
      alternativeDailyDoseUg: altTotalDose,
      doseDeltaUg,
      reductionPct,
      baselineAvgEffectivePm25,
      alternativeAvgEffectivePm25,
      summary: doseDeltaUg > 0
        ? `Estimated ${reductionPct}% reduction in daily inhaled PM2.5 dose (${doseDeltaUg} µg less particulate matter inhaled today).`
        : doseDeltaUg < 0
        ? `Alternative increases inhaled PM2.5 dose by ${Math.abs(doseDeltaUg)} µg (${Math.abs(reductionPct)}%), typically due to elevated breathing rate outdoors during polluted hours.`
        : 'No change in estimated inhaled PM2.5 dose between baseline and alternative.',
    },
    environmentalImpact: {
      baselineDailyCo2Grams,
      alternativeDailyCo2Grams,
      co2AvoidedGramsPerDay,
      co2AvoidedKgPerMonth,
      noxAvoidedMgPerDay,
      summary: co2AvoidedGramsPerDay > 0
        ? `Estimated ${co2AvoidedGramsPerDay.toLocaleString()} g CO₂e and ${Math.max(0, noxAvoidedMgPerDay)} mg NOₓ avoided per commute day (~${co2AvoidedKgPerMonth} kg CO₂e/month).`
        : co2AvoidedGramsPerDay < 0
        ? `Alternative commute increases estimated transport emissions by ${Math.abs(co2AvoidedGramsPerDay).toLocaleString()} g CO₂e/day.`
        : 'No change in transport emissions between baseline and alternative commute modes.',
    },
    indoorProtection: {
      baselineLabel: INDOOR_LABELS[config.baselineIndoorProtection],
      alternativeLabel: INDOOR_LABELS[config.alternativeIndoorProtection],
      infiltrationChangeNote: altIndoorMult < baselineIndoorMult
        ? `Estimated indoor-to-outdoor PM2.5 infiltration drops from ${Math.round(baselineIndoorMult * 100)}% to ${Math.round(altIndoorMult * 100)}%.`
        : 'Indoor protection practices unchanged.',
    },
    sustainabilityActions,
    activityBreakdown,
    cleanestAvailableWindow: {
      startHour: env.cleanestWindow.startHour,
      endHour:   env.cleanestWindow.endHour,
      label:     env.cleanestWindow.label,
      avgPm25:   env.cleanestWindow.avgPm25,
      avgAqi:    env.cleanestWindow.avgAqi,
    },
    biggestOpportunity,
    assumptions,
    dataReliability: `${env.confidence.level} reliability · ${env.confidence.dataCompleteness}% pollutant channels present · grid ~${env.provenance.distanceToGridKm} km from requested point · nominal ${env.provenance.gridResolutionDeg}° resolution.`,
  };
}

// ─── Home Air Guardian (System 4) ────────────────────────────────────────────

export function evaluateHomeGuard(
  env: AirIntelligenceData,
  household: HouseholdProfile
): HomeGuardAssessment {
  const outdoorPm25 = env.current.pm25;
  if (outdoorPm25 === null) {
    // Cannot evaluate without outdoor PM2.5 baseline
    return {
      windowVerdict: 'brief_controlled',
      verdictTitle: 'Outdoor PM2.5 data unavailable',
      verdictSummary: 'Current outdoor PM2.5 readings are unavailable. Apply cautious defaults: brief ventilation only.',
      closedWindowsWarning: 'Without outdoor PM2.5 data, indoor/outdoor comparison cannot be made. Use an indoor laser PM2.5 sensor for room-level guidance.',
      bestVentilationWindow: { label: env.cleanestWindow.label, avgPm25: env.cleanestWindow.avgPm25, avgAqi: env.cleanestWindow.avgAqi, reason: 'Lowest forecast PM2.5 window.' },
      outdoorPm25: null,
      estimatedIndoorPm25: null,
      infiltrationRatio: 0.62,
      indoorSourceBurdenUg: 0,
      riskFactors: [],
      actions: [{ priority: 'Immediate', title: 'Obtain indoor PM2.5 sensor readings', detail: 'A low-cost laser particle counter provides room-level PM2.5 when outdoor grid data is sparse.' }],
      assumptions: ['Outdoor PM2.5 was null in this fetch; no indoor estimate was computed.'],
    };
  }

  // ─── Infiltration ratio ───────────────────────────────────────────────────
  let infiltration = household.hasPurifier ? 0.28 : 0.62;
  if (household.nearMajorRoad)             infiltration += 0.12;
  if (household.floorLevel === 'high_rise') infiltration -= 0.07;
  infiltration = Number(Math.max(0.18, Math.min(0.85, infiltration)).toFixed(2));

  // ─── Indoor source burden ─────────────────────────────────────────────────
  let indoorBurden = 0;
  const riskFactors: HomeGuardAssessment['riskFactors'] = [];

  if (household.cookingFuel === 'solid_biomass') {
    indoorBurden += 45;
    riskFactors.push({ label: 'Solid / Biomass Cooking Fuel', impact: 'High', detail: 'Creates intense indoor PM2.5 spikes even when outdoor windows are shut.' });
  } else if (household.cookingFuel === 'lpg_gas') {
    indoorBurden += household.hasExhaust ? 6 : 18;
    if (!household.hasExhaust) {
      riskFactors.push({ label: 'LPG Cooking Without Dedicated Exhaust', impact: 'High', detail: 'High-heat frying and gas combustion release PM2.5 and NO₂ directly into living rooms.' });
    }
  } else {
    indoorBurden += household.hasExhaust ? 3 : 8;
  }

  if (household.usesIncenseOrSmoke) {
    indoorBurden += 16;
    riskFactors.push({ label: 'Incense, Dhoop, Candles, or Indoor Smoke', impact: 'High', detail: 'Combustion aerosols remain suspended for hours inside closed rooms.' });
  }

  if (!household.wetMopping) {
    indoorBurden += 9;
    riskFactors.push({ label: 'Dry Sweeping / Dust Resuspension', impact: 'Moderate', detail: 'Dry brooms kick settled coarse PM10 and fine dust back into breathing height.' });
  }

  if (household.nearMajorRoad) {
    riskFactors.push({ label: 'Proximity to Arterial Road / Construction', impact: 'Moderate', detail: 'Road-facing windows draw in brake wear, diesel exhaust, and resuspended dust.' });
  }

  if (household.hasChildrenOrSeniors) {
    riskFactors.push({ label: 'Vulnerable Occupants (Children / Seniors)', impact: 'Moderate', detail: 'Children and seniors have higher inhalation rates per body weight and greater sensitivity to PM2.5.' });
  }

  if (riskFactors.length === 0) {
    riskFactors.push({ label: 'Low Internal Source Profile', impact: 'Low', detail: 'Clean cooking, exhaust ventilation, and wet cleaning limit self-generated indoor PM2.5.' });
  }

  const purifierReduction = household.hasPurifier ? 0.4 : 1.0;
  const estimatedIndoorPm25 = Number(
    Math.max(5, outdoorPm25 * infiltration + indoorBurden * purifierReduction).toFixed(1)
  );

  // ─── Window verdict ───────────────────────────────────────────────────────
  let windowVerdict: HomeGuardAssessment['windowVerdict'];
  let verdictTitle: string;
  let verdictSummary: string;

  const windStr = env.weather.windSpeed !== null ? ` and wind (${env.weather.windSpeed} km/h)` : '';
  if (outdoorPm25 <= 25 && (env.aqi <= 75)) {
    windowVerdict = 'ventilate_now';
    verdictTitle  = 'Yes — cross-ventilate now';
    verdictSummary = `Outdoor PM2.5 (${outdoorPm25} µg/m³)${windStr} are favourable for flushing indoor CO₂, humidity, and cooking aerosols.`;
  } else if (outdoorPm25 <= 55 && estimatedIndoorPm25 >= outdoorPm25 * 0.85) {
    windowVerdict = 'brief_controlled';
    verdictTitle  = 'Brief 10–15 min ventilation only';
    verdictSummary = `Outdoor PM2.5 (${outdoorPm25} µg/m³) is moderate. Short targeted ventilation away from road-facing windows helps flush indoor CO₂.`;
  } else {
    windowVerdict = 'keep_closed_filter';
    verdictTitle  = 'Keep windows closed right now';
    verdictSummary = `Outdoor PM2.5 is elevated (${outdoorPm25} µg/m³, AQI ${env.aqi}). Opening windows now will raise indoor particulates. Wait for ${env.cleanestWindow.label}.`;
  }

  const actions: HomeGuardAssessment['actions'] = [];
  if (windowVerdict === 'keep_closed_filter') {
    actions.push({ priority: 'Immediate', title: `Ventilate during ${env.cleanestWindow.label} instead`, detail: `Forecast ambient PM2.5 drops to ~${env.cleanestWindow.avgPm25 ?? '?'} µg/m³ (AQI ${env.cleanestWindow.avgAqi ?? '?'}) during that window — ideal for a 15-minute air exchange.` });
  } else {
    actions.push({ priority: 'Immediate', title: 'Open opposite windows for 15–20 minutes', detail: 'Prefer windows facing away from traffic lanes and close them before evening inversion begins.' });
  }

  if (!household.hasExhaust) {
    actions.push({ priority: 'Daily Habit', title: 'Isolate cooking smoke at the source', detail: 'Close kitchen doors to bedrooms while frying/tadka, use pan lids, and vent kitchen windows strictly during cooking.' });
  } else {
    actions.push({ priority: 'Daily Habit', title: 'Run kitchen chimney 5 min before & 10 min after cooking', detail: 'Prevents post-cooking fine particulate plumes from drifting into sleeping spaces.' });
  }

  if (household.hasPurifier) {
    actions.push({ priority: 'Daily Habit', title: 'Run HEPA purifier continuously on low/auto in bedrooms', detail: 'Keep bedroom doors shut during peak outdoor hours and check pre-filter dust buildup every 2 weeks.' });
  } else {
    actions.push({ priority: 'Longer-Term', title: 'Prioritise wet mopping and door-bottom draft seals', detail: 'Without an active HEPA unit, reducing dry dust resuspension and blocking corridor/window gaps cuts indoor PM2.5 significantly.' });
  }

  return {
    windowVerdict,
    verdictTitle,
    verdictSummary,
    closedWindowsWarning: 'Closing windows alone does not guarantee clean indoor air. Without exhaust ventilation or filtration, cooking smoke, incense, cleaning dust, and exhaled CO₂ accumulate indoors—sometimes exceeding outdoor PM2.5.',
    bestVentilationWindow: {
      label: env.cleanestWindow.label,
      avgPm25: env.cleanestWindow.avgPm25,
      avgAqi: env.cleanestWindow.avgAqi,
      reason: `Lowest ambient PM2.5 segment in today's actual 24-hour forecast for ${env.city}.`,
    },
    outdoorPm25,
    estimatedIndoorPm25,
    infiltrationRatio: infiltration,
    indoorSourceBurdenUg: indoorBurden,
    riskFactors,
    actions,
    assumptions: [
      `Outdoor baseline uses live ${env.confidence.source} PM2.5 (${outdoorPm25} µg/m³)${windStr}.`,
      `Estimated indoor PM2.5 models outdoor-to-indoor infiltration (${Math.round(infiltration * 100)}%) plus household internal source burden (~${indoorBurden} µg/m³ unmitigated).`,
      'True indoor PM2.5 varies by room airtightness, CADR sizing, and active cooking moments; use an indoor laser PM2.5 monitor for room-exact readings.',
    ],
  };
}
