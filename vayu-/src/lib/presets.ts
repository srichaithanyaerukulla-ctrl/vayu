import type {
  CityPreset,
  CommuteMode,
  CpcbCategory,
  HouseholdProfile,
  IndoorProtectionMode,
  ReportCategory,
  RoutineActivity,
  UsAqiCategory,
} from '../types/vayu';

export const CITY_PRESETS: CityPreset[] = [
  { id: 'delhi', name: 'New Delhi', region: 'NCT, India', lat: 28.6139, lng: 77.209, timezone: 'Asia/Kolkata' },
  { id: 'bengaluru', name: 'Bengaluru', region: 'Karnataka, India', lat: 12.9716, lng: 77.5946, timezone: 'Asia/Kolkata' },
  { id: 'hyderabad', name: 'Hyderabad', region: 'Telangana, India', lat: 17.385, lng: 78.4867, timezone: 'Asia/Kolkata' },
  { id: 'mumbai', name: 'Mumbai', region: 'Maharashtra, India', lat: 19.076, lng: 72.8777, timezone: 'Asia/Kolkata' },
  { id: 'chennai', name: 'Chennai', region: 'Tamil Nadu, India', lat: 13.0827, lng: 80.2707, timezone: 'Asia/Kolkata' },
  { id: 'pune', name: 'Pune', region: 'Maharashtra, India', lat: 18.5204, lng: 73.8567, timezone: 'Asia/Kolkata' },
  { id: 'kolkata', name: 'Kolkata', region: 'West Bengal, India', lat: 22.5726, lng: 88.3639, timezone: 'Asia/Kolkata' },
  { id: 'london', name: 'London', region: 'United Kingdom', lat: 51.5072, lng: -0.1276, timezone: 'Europe/London' },
  { id: 'sf', name: 'San Francisco', region: 'California, USA', lat: 37.7749, lng: -122.4194, timezone: 'America/Los_Angeles' },
];

export const ROUTINE_PRESETS: Record<'student' | 'commuter' | 'family', RoutineActivity[]> = {
  student: [
    { id: 'act-walk', label: 'Morning Walk', category: 'walk', startHour: 6, endHour: 7, location: 'outdoor', intensity: 'moderate' },
    { id: 'act-commute-am', label: 'Morning College Commute', category: 'commute', startHour: 8, endHour: 9, location: 'commute', intensity: 'light' },
    { id: 'act-college', label: 'College Classes & Campus', category: 'work_study', startHour: 9, endHour: 16, location: 'indoor', intensity: 'rest' },
    { id: 'act-commute-pm', label: 'Return Commute', category: 'commute', startHour: 16, endHour: 17, location: 'commute', intensity: 'light' },
    { id: 'act-exercise', label: 'Evening Outdoor Exercise', category: 'exercise', startHour: 18, endHour: 19, location: 'outdoor', intensity: 'vigorous' },
    { id: 'act-home', label: 'Home Study & Rest', category: 'home', startHour: 19, endHour: 23, location: 'indoor', intensity: 'rest' },
  ],
  commuter: [
    { id: 'act-jog', label: 'Morning Park Run', category: 'exercise', startHour: 7, endHour: 8, location: 'outdoor', intensity: 'vigorous' },
    { id: 'act-commute-am', label: 'Office Morning Commute', category: 'commute', startHour: 9, endHour: 10, location: 'commute', intensity: 'light' },
    { id: 'act-office', label: 'Office Hours', category: 'work_study', startHour: 10, endHour: 18, location: 'indoor', intensity: 'rest' },
    { id: 'act-commute-pm', label: 'Evening Return Commute', category: 'commute', startHour: 18, endHour: 19, location: 'commute', intensity: 'light' },
    { id: 'act-errands', label: 'Evening Market Errands', category: 'errands', startHour: 19, endHour: 20, location: 'outdoor', intensity: 'light' },
    { id: 'act-home', label: 'Home Evening', category: 'home', startHour: 20, endHour: 23, location: 'indoor', intensity: 'rest' },
  ],
  family: [
    { id: 'act-school-drop', label: 'School Drop-off Commute', category: 'commute', startHour: 7, endHour: 8, location: 'commute', intensity: 'light' },
    { id: 'act-market', label: 'Morning Groceries & Errands', category: 'errands', startHour: 9, endHour: 10, location: 'outdoor', intensity: 'light' },
    { id: 'act-home-day', label: 'Home Cooking & Daytime', category: 'home', startHour: 10, endHour: 16, location: 'indoor', intensity: 'rest' },
    { id: 'act-park', label: 'Family Park Walk', category: 'walk', startHour: 17, endHour: 18, location: 'outdoor', intensity: 'moderate' },
    { id: 'act-home-eve', label: 'Family Dinner & Evening', category: 'home', startHour: 18, endHour: 22, location: 'indoor', intensity: 'rest' },
  ],
};

export const DEFAULT_HOUSEHOLD: HouseholdProfile = {
  cookingFuel: 'lpg_gas',
  hasExhaust: false,
  hasPurifier: false,
  purifierCadrTier: 'none',
  roomSizeTier: 'medium_room',
  nearMajorRoad: true,
  usesIncenseOrSmoke: false,
  wetMopping: true,
  floorLevel: 'mid_rise',
  hasChildrenOrSeniors: false,
};

export const COMMUTE_OPTIONS: { value: CommuteMode; label: string; co2Note: string }[] = [
  { value: 'two_wheeler', label: 'Two-wheeler (open road)', co2Note: '~72 g CO₂e/km' },
  { value: 'solo_car', label: 'Solo petrol/diesel car', co2Note: '~171 g CO₂e/km' },
  { value: 'auto_rickshaw', label: 'Auto-rickshaw', co2Note: '~95 g CO₂e/km' },
  { value: 'shared_bus', label: 'Shared city bus / carpool', co2Note: '~38 g CO₂e/km' },
  { value: 'metro_rail', label: 'Metro / electric rail', co2Note: '~24 g CO₂e/km' },
  { value: 'cycling_walking', label: 'Walking / cycling', co2Note: '0 g CO₂e/km' },
];

export const INDOOR_OPTIONS: { value: IndoorProtectionMode; label: string }[] = [
  { value: 'natural_only', label: 'Natural ventilation only' },
  { value: 'exhaust_dust_control', label: 'Kitchen exhaust + wet dust control' },
  { value: 'hepa_purifier', label: 'HEPA purifier + peak-hour sealing' },
];

export const REPORT_CATEGORIES: { value: ReportCategory; label: string; short: string }[] = [
  { value: 'visible_smoke', label: 'Visible smoke plume', short: 'Visible smoke' },
  { value: 'waste_burning', label: 'Open waste / biomass burning', short: 'Waste burning' },
  { value: 'construction_dust', label: 'Uncontrolled construction dust', short: 'Construction dust' },
  { value: 'unusual_odour', label: 'Unusual chemical / burning odour', short: 'Unusual odour' },
  { value: 'industrial_emissions', label: 'Suspected industrial stack emissions', short: 'Industrial emissions' },
];

export function getCpcbTone(category: CpcbCategory | null): {
  text: string;
  accent: string;
  surface: string;
  bar: string;
} {
  switch (category) {
    case 'Good':
      return { text: 'text-[#15803D]', accent: '#15803D', surface: 'bg-[#15803D]/8', bar: 'bg-[#15803D]' };
    case 'Satisfactory':
      return { text: 'text-[#0F766E]', accent: '#0F766E', surface: 'bg-[#0F766E]/8', bar: 'bg-[#0F766E]' };
    case 'Moderate':
      return { text: 'text-[#B45309]', accent: '#B45309', surface: 'bg-[#B45309]/8', bar: 'bg-[#B45309]' };
    case 'Poor':
      return { text: 'text-[#C2410C]', accent: '#C2410C', surface: 'bg-[#C2410C]/8', bar: 'bg-[#C2410C]' };
    case 'Very Poor':
      return { text: 'text-[#B91C1C]', accent: '#B91C1C', surface: 'bg-[#B91C1C]/8', bar: 'bg-[#B91C1C]' };
    case 'Severe':
      return { text: 'text-[#7F1D1D]', accent: '#7F1D1D', surface: 'bg-[#7F1D1D]/8', bar: 'bg-[#7F1D1D]' };
    default:
      return { text: 'text-slate-600', accent: '#64748B', surface: 'bg-slate-100', bar: 'bg-slate-400' };
  }
}

export function getUsAqiTone(category: UsAqiCategory | null): {
  text: string;
  accent: string;
  surface: string;
  bar: string;
} {
  switch (category) {
    case 'Good':
      return { text: 'text-[#15803D]', accent: '#15803D', surface: 'bg-[#15803D]/8', bar: 'bg-[#15803D]' };
    case 'Moderate':
      return { text: 'text-[#B45309]', accent: '#B45309', surface: 'bg-[#B45309]/8', bar: 'bg-[#B45309]' };
    case 'Unhealthy for Sensitive Groups':
      return { text: 'text-[#C2410C]', accent: '#C2410C', surface: 'bg-[#C2410C]/8', bar: 'bg-[#C2410C]' };
    case 'Unhealthy':
      return { text: 'text-[#B91C1C]', accent: '#B91C1C', surface: 'bg-[#B91C1C]/8', bar: 'bg-[#B91C1C]' };
    case 'Very Unhealthy':
      return { text: 'text-[#7F1D1D]', accent: '#7F1D1D', surface: 'bg-[#7F1D1D]/8', bar: 'bg-[#7F1D1D]' };
    case 'Hazardous':
      return { text: 'text-[#581C87]', accent: '#581C87', surface: 'bg-[#581C87]/8', bar: 'bg-[#581C87]' };
    default:
      return { text: 'text-slate-600', accent: '#64748B', surface: 'bg-slate-100', bar: 'bg-slate-400' };
  }
}

export function getAqiTone(status: string | null): {
  text: string;
  accent: string;
  surface: string;
  bar: string;
} {
  return getCpcbTone(status as CpcbCategory) || getUsAqiTone(status as UsAqiCategory);
}

export function formatHour12(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:00 ${suffix}`;
}
