import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCpcbAqi,
  classifyCpcb,
  classifyUsAqi,
  analyzeAirshift,
  evaluateHomeGuard,
} from '../server/decisionEngine.ts';
import type { AirIntelligenceData, HouseholdProfile, RoutineActivity } from '../src/types/vayu.ts';

describe('VAYU Decision Engine — CPCB & US AQI Standards', () => {
  it('should correctly classify CPCB AQI bands', () => {
    assert.equal(classifyCpcb(25), 'Good');
    assert.equal(classifyCpcb(50), 'Good');
    assert.equal(classifyCpcb(75), 'Satisfactory');
    assert.equal(classifyCpcb(100), 'Satisfactory');
    assert.equal(classifyCpcb(150), 'Moderate');
    assert.equal(classifyCpcb(200), 'Moderate');
    assert.equal(classifyCpcb(250), 'Poor');
    assert.equal(classifyCpcb(300), 'Poor');
    assert.equal(classifyCpcb(350), 'Very Poor');
    assert.equal(classifyCpcb(400), 'Very Poor');
    assert.equal(classifyCpcb(450), 'Severe');
    assert.equal(classifyCpcb(null), 'Unavailable');
  });

  it('should correctly classify US AQI bands without mixing with CPCB', () => {
    assert.equal(classifyUsAqi(45), 'Good');
    assert.equal(classifyUsAqi(80), 'Moderate');
    assert.equal(classifyUsAqi(120), 'Unhealthy for Sensitive Groups');
    assert.equal(classifyUsAqi(160), 'Unhealthy');
    assert.equal(classifyUsAqi(250), 'Very Unhealthy');
    assert.equal(classifyUsAqi(350), 'Hazardous');
    assert.equal(classifyUsAqi(null), 'Unavailable');
  });

  it('should require at least 3 sub-indices for CPCB AQI, returning null otherwise', () => {
    // Only 2 pollutants available -> should return null
    const incomplete = computeCpcbAqi({
      pm25: 60,
      pm10: 120,
      no2: null,
      co: null,
      o3: null,
      so2: null,
    });
    assert.equal(incomplete, null);

    // 3 valid pollutants -> returns highest sub-index
    const complete = computeCpcbAqi({
      pm25: 60,
      pm10: 120,
      no2: 40,
      co: null,
      o3: null,
      so2: null,
    });
    assert.ok(complete !== null);
    assert.ok(typeof complete === 'number');
    assert.ok(complete > 0);
  });
});

describe('VAYU Decision Engine — AIRSHIFT & Home Guard', () => {
  const mockRoutine: RoutineActivity[] = [
    {
      id: 'act-1',
      label: 'Morning commute',
      category: 'commute',
      startHour: 8,
      endHour: 9,
      location: 'commute',
      intensity: 'light',
    },
    {
      id: 'act-2',
      label: 'Work in office',
      category: 'work',
      startHour: 9,
      endHour: 17,
      location: 'indoor',
      intensity: 'light',
    },
  ];

  const hourlySample = Array.from({ length: 24 }, (_, i) => ({
    time: `2026-11-27T${String(i).padStart(2, '0')}:00:00Z`,
    hourLabel: `${i}:00`,
    hour24: i,
    pm25: 70 + (i % 5) * 10,
    pm10: 140,
    no2: 40,
    co: 700,
    o3: 30,
    so2: 10,
    aqi: 200,
    temperature: 22,
    humidity: 50,
    windSpeed: 6,
    isForecast: i >= 12,
  }));

  const mockEnv: AirIntelligenceData = {
    city: 'Delhi',
    lat: 28.61,
    lng: 77.21,
    usAqi: 180,
    usAqiCategory: 'Unhealthy',
    cpcbAqi: 220,
    cpcbCategory: 'Poor',
    aqi: 220,
    status: 'Poor',
    dominantPollutant: 'PM2.5',
    priorityHeadline: 'Prioritise indoor filtration',
    priorityDetail: 'PM2.5 levels are elevated.',
    current: {
      pm25: 85,
      pm10: 160,
      no2: 45,
      co: 850,
      o3: 35,
      so2: 12,
    },
    weather: {
      temperature: 24,
      humidity: 55,
      windSpeed: 8,
      weatherLabel: 'Haze',
    },
    historical24h: hourlySample,
    hourly: hourlySample,
    cleanestWindow: {
      label: '14:00 - 16:00',
      avgAqi: 150,
      avgPm25: 60,
      startHour: 14,
      endHour: 16,
    },
    peakWindow: {
      label: '07:00 - 09:00',
      avgAqi: 240,
      avgPm25: 110,
      startHour: 7,
      endHour: 9,
    },
    confidence: {
      score: 85,
      level: 'High',
      source: 'Open-Meteo European Atmosphere (CAMS)',
      measurementTimestamp: '2026-11-27T12:00:00Z',
      distanceKm: 2.1,
      dataCompleteness: 100,
      readingType: 'Measured + Modelled Grid',
      honestyNote: 'Grid distance 2.1km',
    },
    provenance: {
      gridLat: 28.62,
      gridLng: 77.22,
      distanceToGridKm: 2.1,
      gridResolutionDeg: 0.1,
      validChannels: 6,
      totalChannels: 6,
      observationTimestamp: '2026-11-27T12:00:00Z',
      fetchedAt: '2026-11-27T12:00:00Z',
      readingType: 'Measured + Modelled Grid',
      source: 'Open-Meteo European Atmosphere (CAMS)',
      honestyNote: 'Atmospheric model grid',
    },
  };

  const mockHousehold: HouseholdProfile = {
    cookingFuel: 'lpg_gas',
    hasExhaust: true,
    hasPurifier: true,
    floorLevel: 'mid_rise',
    nearMajorRoad: false,
    usesIncenseOrSmoke: false,
    wetMopping: true,
  };

  it('should analyze AIRSHIFT scenario and separate health dose from transport emissions', () => {
    const res = analyzeAirshift(mockEnv, mockRoutine, {
      baselineCommuteMode: 'two_wheeler',
      alternativeCommuteMode: 'metro_rail',
      commuteDistanceKm: 14,
      outdoorTimingShift: 'shift_to_cleanest',
      baselineIndoorProtection: 'natural_only',
      alternativeIndoorProtection: 'hepa_purifier',
      keepFixedWorkStudyTimings: true,
    });

    assert.ok(res.personalExposure);
    assert.ok(res.environmentalImpact);
    assert.ok(typeof res.personalExposure.baselineDailyDoseUg === 'number');
    assert.ok(typeof res.personalExposure.alternativeDailyDoseUg === 'number');
    assert.ok(typeof res.environmentalImpact.co2AvoidedGramsPerDay === 'number');
    assert.ok(res.assumptions.length > 0);
  });

  it('should evaluate Home Guard and handle nullable outdoor PM2.5 safely', () => {
    const resWithData = evaluateHomeGuard(mockEnv, mockHousehold);
    assert.ok(resWithData.outdoorPm25 !== null);
    assert.ok(resWithData.estimatedIndoorPm25 !== null);
    assert.ok(resWithData.actions.length > 0);

    // Test with missing PM2.5
    const envNoPm25: AirIntelligenceData = {
      ...mockEnv,
      current: { ...mockEnv.current, pm25: null },
    };
    const resNoData = evaluateHomeGuard(envNoPm25, mockHousehold);
    assert.equal(resNoData.outdoorPm25, null);
    assert.equal(resNoData.estimatedIndoorPm25, null);
    assert.equal(resNoData.windowVerdict, 'brief_controlled');
  });
});
