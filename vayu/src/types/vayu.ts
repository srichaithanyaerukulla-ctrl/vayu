// ─── Core geographic types ────────────────────────────────────────────────────

export interface CityPreset {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  timezone: string;
}

// ─── CPCB Indian AQI (6 bands, A02) ──────────────────────────────────────────
// Source: CPCB National Air Quality Index, 2014
export type CpcbCategory =
  | 'Good'          // 0–50
  | 'Satisfactory'  // 51–100
  | 'Moderate'      // 101–200
  | 'Poor'          // 201–300
  | 'Very Poor'     // 301–400
  | 'Severe';       // 401–500

// ─── US EPA AQI (6 bands, A02 — never blended with CPCB) ─────────────────────
export type UsAqiCategory =
  | 'Good'                        // 0–50
  | 'Moderate'                    // 51–100
  | 'Unhealthy for Sensitive Groups' // 101–150
  | 'Unhealthy'                   // 151–200
  | 'Very Unhealthy'              // 201–300
  | 'Hazardous';                  // 301–500

// Legacy alias used by OverviewView (maps to CPCB for Indian cities)
export type AqiStatusBand = CpcbCategory;

// ─── Data provenance (replaces fake confidence score, B01) ───────────────────
export interface DataProvenance {
  /** Actual Open-Meteo grid latitude returned in response */
  gridLat: number;
  /** Actual Open-Meteo grid longitude returned in response */
  gridLng: number;
  /** Geodesic distance from requested point to nearest grid centroid (km) */
  distanceToGridKm: number;
  /** Nominal grid spatial resolution in degrees (from API metadata) */
  gridResolutionDeg: number;
  /** Number of pollutant channels that returned a non-null value */
  validChannels: number;
  /** Total pollutant channels queried */
  totalChannels: number;
  /** ISO 8601 timestamp of the most recent current observation returned */
  observationTimestamp: string | null;
  /** ISO 8601 timestamp when this server fetched the data */
  fetchedAt: string;
  /** Data type label */
  readingType: 'Measured + Modelled Grid' | 'Forecast Only' | 'Estimated';
  /** Source label */
  source: string;
  /** Spatial honesty note */
  honestyNote: string;
}

// ─── Legacy EnvironmentalConfidence alias (kept for backward compat) ──────────
export interface EnvironmentalConfidence {
  score: number;
  level: 'High' | 'Moderate' | 'Limited';
  source: string;
  measurementTimestamp: string;
  distanceKm: number;
  dataCompleteness: number;
  readingType: 'Measured + Modelled Grid' | 'Forecast' | 'Estimated';
  honestyNote: string;
}

// ─── Hourly data point ────────────────────────────────────────────────────────
export interface HourlyPoint {
  time: string;
  hourLabel: string;
  hour24: number;
  /** US AQI at this hour (may be null if unavailable) */
  aqi: number | null;
  /** PM2.5 µg/m³ (null = genuinely missing, A09) */
  pm25: number | null;
  /** PM10 µg/m³ (null = genuinely missing) */
  pm10: number | null;
  /** NO₂ µg/m³ (null = genuinely missing) */
  no2: number | null;
  /** O₃ µg/m³ (null = genuinely missing) */
  o3: number | null;
  /** CO µg/m³ (null = genuinely missing) */
  co: number | null;
  /** Temperature °C (null = unavailable) */
  temperature: number | null;
  /** Relative humidity % (null = unavailable) */
  humidity: number | null;
  /** Wind speed km/h (null = unavailable) */
  windSpeed: number | null;
  /** true = this point is a model forecast; false = recent observation */
  isForecast: boolean;
}

// ─── Live air intelligence data (System 1) ───────────────────────────────────
export interface AirIntelligenceData {
  city: string;
  lat: number;
  lng: number;

  // US AQI from Open-Meteo CAMS (clearly labelled, A02)
  usAqi: number | null;
  usAqiCategory: UsAqiCategory | null;

  // CPCB AQI is computed server-side when all required sub-index pollutants
  // are available. null = not computable from available data (A03, A02)
  cpcbAqi: number | null;
  cpcbCategory: CpcbCategory | null;

  // Legacy field: maps to CPCB for Indian cities, US AQI otherwise (OverviewView compat)
  aqi: number;
  status: AqiStatusBand;

  dominantPollutant: string;
  priorityHeadline: string;
  priorityDetail: string;

  current: {
    pm25: number | null;   // A09, A12
    pm10: number | null;
    no2: number | null;
    co: number | null;
    o3: number | null;
    so2: number | null;
  };

  weather: {
    temperature: number | null;   // A11, A12
    humidity: number | null;
    windSpeed: number | null;
    weatherLabel: string;
  };

  provenance: DataProvenance;

  // Backward-compat alias used by OverviewView
  confidence: EnvironmentalConfidence;

  historical24h: HourlyPoint[];
  hourly: HourlyPoint[];

  cleanestWindow: {
    startHour: number;
    endHour: number;
    label: string;
    avgAqi: number | null;
    avgPm25: number | null;
  };
  peakWindow: {
    startHour: number;
    endHour: number;
    label: string;
    avgAqi: number | null;
    avgPm25: number | null;
  };

  fetchedAt: string;
}

// ─── Commute & protection types ───────────────────────────────────────────────
export type CommuteMode =
  | 'two_wheeler'
  | 'solo_car'
  | 'auto_rickshaw'
  | 'shared_bus'
  | 'metro_rail'
  | 'cycling_walking';

export type IndoorProtectionMode =
  | 'natural_only'
  | 'exhaust_dust_control'
  | 'hepa_purifier';

export type OutdoorTimingShift =
  | 'keep_current'
  | 'shift_cleanest_window'
  | 'move_indoors';

// ─── Daily routine ────────────────────────────────────────────────────────────
export interface RoutineActivity {
  id: string;
  label: string;
  category: 'walk' | 'commute' | 'work_study' | 'exercise' | 'errands' | 'home';
  startHour: number;
  endHour: number;
  location: 'outdoor' | 'commute' | 'indoor';
  intensity: 'rest' | 'light' | 'moderate' | 'vigorous';
}

// ─── Household profile (Home Air Guardian) ────────────────────────────────────
export type PurifierCadrTier = 'none' | 'low_cadr' | 'medium_cadr' | 'high_cadr';
export type RoomSizeTier = 'small_room' | 'medium_room' | 'large_room';

export interface HouseholdProfile {
  cookingFuel: 'lpg_gas' | 'induction_electric' | 'solid_biomass';
  hasExhaust: boolean;
  hasPurifier: boolean;
  /** CADR tier of the purifier (affects infiltration modelling) */
  purifierCadrTier: PurifierCadrTier;
  /** Room size tier for CADR effectiveness calculation */
  roomSizeTier: RoomSizeTier;
  nearMajorRoad: boolean;
  usesIncenseOrSmoke: boolean;
  wetMopping: boolean;
  floorLevel: 'ground_low' | 'mid_rise' | 'high_rise';
  /** Presence of children (<12) or seniors (>65) — affects health risk weighting */
  hasChildrenOrSeniors: boolean;
}

// ─── AIRSHIFT scenario config ─────────────────────────────────────────────────
export interface AirshiftScenarioConfig {
  baselineCommuteMode: CommuteMode;
  alternativeCommuteMode: CommuteMode;
  commuteDistanceKm: number;
  outdoorTimingShift: OutdoorTimingShift;
  baselineIndoorProtection: IndoorProtectionMode;
  alternativeIndoorProtection: IndoorProtectionMode;
  keepFixedWorkStudyTimings: boolean;
}

// ─── AIRSHIFT activity-level breakdown ───────────────────────────────────────
export interface ActivityExposureRow {
  id: string;
  label: string;
  category: RoutineActivity['category'];
  baselineTimeLabel: string;
  alternativeTimeLabel: string;
  baselineAvgPm25: number | null;
  alternativeAvgPm25: number | null;
  baselineDoseUg: number;
  alternativeDoseUg: number;
  changePct: number;
  note: string;
}

// ─── AIRSHIFT comparison output ───────────────────────────────────────────────
export interface AirshiftComparison {
  personalExposure: {
    baselineDailyDoseUg: number;
    alternativeDailyDoseUg: number;
    doseDeltaUg: number;
    reductionPct: number;
    baselineAvgEffectivePm25: number | null;
    alternativeAvgEffectivePm25: number | null;
    summary: string;
  };
  environmentalImpact: {
    baselineDailyCo2Grams: number;
    alternativeDailyCo2Grams: number;
    co2AvoidedGramsPerDay: number;
    co2AvoidedKgPerMonth: number;
    noxAvoidedMgPerDay: number;
    summary: string;
  };
  indoorProtection: {
    baselineLabel: string;
    alternativeLabel: string;
    infiltrationChangeNote: string;
  };
  sustainabilityActions: string[];
  activityBreakdown: ActivityExposureRow[];
  cleanestAvailableWindow: {
    startHour: number;
    endHour: number;
    label: string;
    avgPm25: number | null;
    avgAqi: number | null;
  };
  biggestOpportunity: {
    headline: string;
    detail: string;
    primaryLever: 'commute' | 'timing' | 'indoor';
  };
  assumptions: string[];
  dataReliability: string;
}

// ─── Home Air Guardian assessment ────────────────────────────────────────────
export interface HomeGuardAssessment {
  windowVerdict: 'ventilate_now' | 'brief_controlled' | 'keep_closed_filter';
  verdictTitle: string;
  verdictSummary: string;
  closedWindowsWarning: string;
  bestVentilationWindow: {
    label: string;
    avgPm25: number | null;
    avgAqi: number | null;
    reason: string;
  };
  outdoorPm25: number | null;
  estimatedIndoorPm25: number | null;
  infiltrationRatio: number;
  indoorSourceBurdenUg: number;
  riskFactors: {
    label: string;
    impact: 'High' | 'Moderate' | 'Low';
    detail: string;
  }[];
  actions: {
    priority: 'Immediate' | 'Daily Habit' | 'Longer-Term';
    title: string;
    detail: string;
  }[];
  assumptions: string[];
}

// ─── Gemini 6-part explainable decision ──────────────────────────────────────
export interface ExplainableDecision {
  whatIsHappening: string;
  whatToDo: string;
  whyRecommended: string;
  expectedBenefitPersonal: string;
  expectedBenefitEnvironmental: string;
  assumptionsUsed: string[];
  dataReliability: string;
  generatedAt: string;
  modelUsed: string;
  fallbackNotice?: string;
}

// ─── Community Air Network ────────────────────────────────────────────────────
export type ReportCategory =
  | 'visible_smoke'
  | 'waste_burning'
  | 'construction_dust'
  | 'unusual_odour'
  | 'industrial_emissions';

export type ReportSeverity = 'low' | 'moderate' | 'high';
export type VerificationStatus = 'unverified' | 'corroborated' | 'under_review' | 'archived';

export interface CommunityReportItem {
  id: string;
  uid: string;
  authorDisplayName: string;
  city: string;
  areaName: string;
  lat: number;
  lng: number;
  category: ReportCategory;
  severity: ReportSeverity;
  description: string;
  verificationStatus: VerificationStatus;
  corroborationCount: number;
  isPublic: boolean;
  createdAtIso: string;
}

export interface CommunityCluster {
  id: string;
  areaName: string;
  city: string;
  centerLat: number;
  centerLng: number;
  reportCount: number;
  totalCorroborations: number;
  dominantCategory: ReportCategory;
  dateRangeLabel: string;
  verificationSummary: string;
  reports: CommunityReportItem[];
}
