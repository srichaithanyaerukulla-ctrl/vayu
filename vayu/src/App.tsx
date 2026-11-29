import React, { useCallback, useEffect, useState } from 'react';
import type {
  AirIntelligenceData,
  AirshiftComparison,
  AirshiftScenarioConfig,
  CityPreset,
  CommunityReportItem,
  ExplainableDecision,
  HomeGuardAssessment,
  HouseholdProfile,
  RoutineActivity,
} from './types/vayu';
import {
  CITY_PRESETS,
  DEFAULT_HOUSEHOLD,
  ROUTINE_PRESETS,
} from './lib/presets';
import {
  subscribeCommunityReports,
  createCommunityReport,
  corroborateCommunityReport,
  type SavedAirshiftRecord,
} from './lib/firestoreStore';
import { ensureGuestSession } from './lib/firebase';
import { OverviewView } from './components/OverviewView';
import { YourDayView } from './components/YourDayView';
import { AirShiftView } from './components/AirShiftView';
import { HomeGuardView } from './components/HomeGuardView';
import { CommunityAirView } from './components/CommunityAirView';
import { buildLocalDecision } from './lib/localDecision';
import vayuLogoMark from './assets/images/vayu-logo-mark.webp';

// Netlify Functions are called with same-origin relative paths.
// No API base URL or separate backend host is configured.
async function readApiJson(response: Response): Promise<any> {
  const body = await response.text();
  if (!body) return {};
  try {
    // Some platform-generated error responses are labelled text/plain even
    // though their bodies contain JSON. Parse the body first, not the header.
    return JSON.parse(body);
  } catch {
    const contentType = response.headers.get('content-type') || 'unknown content type';
    throw new Error(`API returned ${contentType} with a non-JSON response: ${body.slice(0, 180)}`);
  }
}

type TabId = 'overview' | 'your-day' | 'airshift' | 'home-guard' | 'community';

const NAV_ITEMS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'your-day', label: 'Your Day' },
  { id: 'airshift', label: 'AirShift' },
  { id: 'home-guard', label: 'Home Guard' },
  { id: 'community', label: 'Community' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  // Guest mode uses an invisible Firebase anonymous identity only for shared community actions.
  // No registration screen, email, password or user interaction is required.
  const LOCAL_GUEST_ID = 'vayu-local-guest';
  const [guestUid, setGuestUid] = useState<string | null>(null);
  const [communityAuthError, setCommunityAuthError] = useState<string | null>(null);
  const [communityLoadError, setCommunityLoadError] = useState<string | null>(null);

  // Location & System 1 Live Air Intelligence
  const [selectedCity, setSelectedCity] = useState<CityPreset>(CITY_PRESETS[0]);
  const [environment, setEnvironment] = useState<AirIntelligenceData | null>(null);
  const [loadingEnv, setLoadingEnv] = useState<boolean>(true);
  const [envError, setEnvError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);

  // System 2 Routine & System 3 AIRSHIFT State
  const [persona, setPersona] = useState<'student' | 'commuter' | 'family' | 'custom'>('student');
  const [routine, setRoutine] = useState<RoutineActivity[]>(ROUTINE_PRESETS.student);
  const [airshiftConfig, setAirshiftConfig] = useState<AirshiftScenarioConfig>({
    baselineCommuteMode: 'two_wheeler',
    alternativeCommuteMode: 'metro_rail',
    commuteDistanceKm: 16,
    outdoorTimingShift: 'shift_cleanest_window',
    baselineIndoorProtection: 'natural_only',
    alternativeIndoorProtection: 'exhaust_dust_control',
    keepFixedWorkStudyTimings: true,
  });
  const [comparison, setComparison] = useState<AirshiftComparison | null>(null);
  const [analyzingAirshift, setAnalyzingAirshift] = useState<boolean>(false);

  // System 4 Home Air Guardian State
  const [household, setHousehold] = useState<HouseholdProfile>(DEFAULT_HOUSEHOLD);
  const [homeAssessment, setHomeAssessment] = useState<HomeGuardAssessment | null>(null);

  // Gemini 6-Part Explainable Decision States (per view)
  const [routineDecision, setRoutineDecision] = useState<ExplainableDecision | null>(null);
  const [airshiftDecision, setAirshiftDecision] = useState<ExplainableDecision | null>(null);
  const [homeDecision, setHomeDecision] = useState<ExplainableDecision | null>(null);
  const [decisionLoading, setDecisionLoading] = useState<boolean>(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  // Firestore Persistence States
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [saveProfileMsg, setSaveProfileMsg] = useState<string | null>(null);
  const [savingScenario, setSavingScenario] = useState<boolean>(false);
  const [savedScenarios, setSavedScenarios] = useState<SavedAirshiftRecord[]>([]);
  const [communityReports, setCommunityReports] = useState<CommunityReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState<boolean>(true);

  // Start the invisible anonymous guest session only when the Community tab is opened.
  // This avoids creating Firebase guest accounts for visitors who never use Community.
  useEffect(() => {
    if (activeTab !== 'community' || guestUid) return;
    let active = true;
    ensureGuestSession()
      .then((uid) => { if (active) { setGuestUid(uid); setCommunityAuthError(null); } })
      .catch((error: unknown) => { if (active) setCommunityAuthError(error instanceof Error ? error.message : 'Community guest session is unavailable.'); });
    return () => { active = false; };
  }, [activeTab, guestUid]);

  // Restore this browser's guest profile and saved AIRSHIFT scenarios.
  useEffect(() => {
    try {
      const profile = JSON.parse(localStorage.getItem('vayu-guest-profile') || 'null');
      if (profile) {
        setPersona(profile.persona || 'student');
        if (Array.isArray(profile.routine) && profile.routine.length) setRoutine(profile.routine);
        if (profile.household) setHousehold(profile.household);
        if (profile.commuteDistanceKm) setAirshiftConfig((prev) => ({ ...prev, commuteDistanceKm: profile.commuteDistanceKm }));
        if (profile.city && Number.isFinite(profile.lat) && Number.isFinite(profile.lng)) {
          const matched = CITY_PRESETS.find((city) => city.name === profile.city);
          setSelectedCity(matched || { id: 'custom', name: profile.city, region: 'Saved location', lat: profile.lat, lng: profile.lng, timezone: 'auto' });
        }
      }
      const saved = JSON.parse(localStorage.getItem('vayu-guest-airshift') || '[]');
      if (Array.isArray(saved)) setSavedScenarios(saved);
      const localReports = JSON.parse(localStorage.getItem('vayu-guest-community-reports') || '[]');
      if (Array.isArray(localReports)) setCommunityReports(localReports);
    } catch { /* Ignore corrupted browser cache and continue with defaults. */ }
  }, []);

  // Subscribe only while the Community tab is open to avoid unnecessary Firestore reads.
  useEffect(() => {
    if (activeTab !== 'community') return;
    setLoadingReports(true);
    const unsub = subscribeCommunityReports(
      (items) => {
        setCommunityLoadError(null);
        setCommunityReports((localItems) => [
          ...localItems.filter((item) => item.uid === LOCAL_GUEST_ID),
          ...items,
        ]);
        setLoadingReports(false);
      },
      (error) => {
        setCommunityLoadError(error.message || 'Public community reports could not be loaded.');
        setLoadingReports(false);
      }
    );
    return () => unsub();
  }, [activeTab]);

  // Fetch System 1 Live Air Intelligence from backend
  const loadEnvironment = useCallback(async (city: CityPreset) => {
    setLoadingEnv(true);
    setEnvError(null);
    try {
      const qs = new URLSearchParams({
        city: city.name,
        lat: String(city.lat),
        lng: String(city.lng),
      });
      const res = await fetch(`/api/environment?${qs.toString()}`);
      const json = await readApiJson(res);
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setEnvironment(json as AirIntelligenceData);
    } catch (err) {
      setEnvError(err instanceof Error ? err.message : 'Unable to reach environmental feed.');
    } finally {
      setLoadingEnv(false);
    }
  }, []);

  useEffect(() => {
    void loadEnvironment(selectedCity);
  }, [selectedCity, loadEnvironment]);

  // Run Deterministic Backend AIRSHIFT Calculations whenever environment, routine, or levers change
  useEffect(() => {
    if (!environment || routine.length === 0) return;
    let cancelled = false;
    setAnalyzingAirshift(true);

    fetch('/api/airshift/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ environment, routine, config: airshiftConfig }),
    })
      .then(async (res) => ({ ok: res.ok, data: await readApiJson(res) }))
      .then(({ ok, data }) => {
        if (!cancelled && ok) {
          setComparison(data as AirshiftComparison);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAnalyzingAirshift(false);
      });

    return () => {
      cancelled = true;
    };
  }, [environment, routine, airshiftConfig]);

  // Run Deterministic Backend Home Air Guardian Evaluation whenever environment or household changes
  useEffect(() => {
    if (!environment) return;
    let cancelled = false;

    fetch('/api/home-guard/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ environment, household }),
    })
      .then(async (res) => ({ ok: res.ok, data: await readApiJson(res) }))
      .then(({ ok, data }) => {
        if (!cancelled && ok) {
          setHomeAssessment(data as HomeGuardAssessment);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [environment, household]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setEnvError('Geolocation is not supported by this browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        setSelectedCity({
          id: 'gps',
          name: 'Current Location',
          region: `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`,
          lat,
          lng,
          timezone: 'auto',
        });
        setGpsLoading(false);
      },
      () => {
        setEnvError('Location permission denied. Select a city from the dropdown instead.');
        setGpsLoading(false);
      },
      { timeout: 8000 }
    );
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    setSaveProfileMsg(null);
    try {
      localStorage.setItem('vayu-guest-profile', JSON.stringify({
        city: selectedCity.name, lat: selectedCity.lat, lng: selectedCity.lng, persona,
        commuteDistanceKm: airshiftConfig.commuteDistanceKm, routine, household,
      }));
      setSaveProfileMsg('Routine and household profile saved in this browser.');
      setTimeout(() => setSaveProfileMsg(null), 3500);
    } catch {
      setSaveProfileMsg('Could not save in this browser. Check available storage.');
    } finally { setSavingProfile(false); }
  };

  const runGeminiExplanation = async (
    mode: 'routine' | 'airshift' | 'home_guard',
    userQuestion: string
  ) => {
    if (!environment) return;
    setDecisionLoading(true);
    setDecisionError(null);
    try {
      const res = await fetch('/api/decisions/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          userQuestion,
          environment,
          routine,
          airshiftConfig,
          household,
        }),
        // Do not let a stalled upstream model keep the UI blocked indefinitely.
        signal: AbortSignal.timeout(17000),
      });
      const result = await readApiJson(res);
      if (!res.ok) {
        throw new Error(typeof result?.error === 'string' ? result.error : `Explainability API returned HTTP ${res.status}`);
      }
      const parsed = result as ExplainableDecision;
      const validDecision = parsed
        && typeof parsed.whatIsHappening === 'string'
        && typeof parsed.whatToDo === 'string'
        && typeof parsed.whyRecommended === 'string'
        && Array.isArray(parsed.assumptionsUsed);
      if (!validDecision) {
        throw new Error('Explainability API response was JSON but did not contain the expected decision fields.');
      }
      if (mode === 'routine') setRoutineDecision(parsed);
      else if (mode === 'airshift') setAirshiftDecision(parsed);
      else setHomeDecision(parsed);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'The explainability API could not be reached.';
      console.warn('Using VAYU browser-side decision fallback:', reason);
      const localDecision = buildLocalDecision({
        mode,
        userQuestion,
        environment,
        routine,
        airshift: comparison,
        homeGuard: homeAssessment,
        reason: reason.slice(0, 240),
      });
      if (mode === 'routine') setRoutineDecision(localDecision);
      else if (mode === 'airshift') setAirshiftDecision(localDecision);
      else setHomeDecision(localDecision);
      // The user receives a clearly labelled fallback result instead of a
      // repeating API error card. The cause remains visible in the data notes.
      setDecisionError(null);
    } finally {
      setDecisionLoading(false);
    }
  };

  const handleSaveAirshiftScenario = async (title: string, notes: string) => {
    if (!comparison || !environment) return;
    setSavingScenario(true);
    try {
      const item: SavedAirshiftRecord = {
        id: `local-${Date.now()}`, uid: LOCAL_GUEST_ID, title, city: environment.city,
        baselineMode: airshiftConfig.baselineCommuteMode, alternativeMode: airshiftConfig.alternativeCommuteMode,
        baselineExposureDose: comparison.personalExposure.baselineDailyDoseUg,
        alternativeExposureDose: comparison.personalExposure.alternativeDailyDoseUg,
        exposureReductionPct: comparison.personalExposure.reductionPct,
        emissionsAvoidedGrams: comparison.environmentalImpact.co2AvoidedGramsPerDay,
        notes, createdAtIso: new Date().toISOString(),
      };
      const next = [item, ...savedScenarios].slice(0, 30);
      setSavedScenarios(next);
      localStorage.setItem('vayu-guest-airshift', JSON.stringify(next));
    } finally { setSavingScenario(false); }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F7] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: VAYU logo and wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            aria-label="VAYU home"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E] rounded-lg"
          >
            <img
              src={vayuLogoMark}
              alt=""
              aria-hidden="true"
              className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl object-cover border border-slate-200 shadow-sm"
            />
            <span className="flex flex-col leading-none">
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900">VAYU</span>
              <span className="hidden sm:block mt-1 text-[9px] font-semibold uppercase tracking-[0.13em] text-slate-500">Environmental intelligence</span>
            </span>
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-slate-900 border-[#0D6E6E]'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 text-xs font-medium text-slate-500">Guest mode · Saved on this device</div>
        </div>

        {/* Mobile Compact Horizontal Nav (Stays Under Mobile Sticky Cap) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium text-slate-600"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                  active ? 'text-slate-900 border-[#0D6E6E]' : 'border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>



      {/* Main Content Container */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 md:py-10">
        {activeTab === 'overview' && (
          <OverviewView
            environment={environment}
            loadingEnv={loadingEnv}
            envError={envError}
            comparison={comparison}
            selectedCity={selectedCity}
            onSelectCity={setSelectedCity}
            onUseGps={handleUseGps}
            gpsLoading={gpsLoading}
            onRefresh={() => void loadEnvironment(selectedCity)}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'your-day' && (
          <YourDayView
            environment={environment}
            comparison={comparison}
            persona={persona}
            routine={routine}
            onSelectPersona={(p) => {
              setPersona(p);
              setRoutine(ROUTINE_PRESETS[p]);
            }}
            onUpdateRoutine={(next) => {
              setPersona('custom');
              setRoutine(next);
            }}
            onSaveProfile={handleSaveProfile}
            savingProfile={savingProfile}
            saveMessage={saveProfileMsg}
            onRunRoutineExplanation={() =>
              runGeminiExplanation(
                'routine',
                'Evaluate my daily schedule against today’s real hourly PM2.5 curve and tell me where my highest exposure overlaps are and what realistic adjustment helps most.'
              )
            }
            routineDecision={routineDecision}
            decisionLoading={decisionLoading}
            decisionError={decisionError}
            onOpenAirshift={() => setActiveTab('airshift')}
          />
        )}

        {activeTab === 'airshift' && (
          <AirShiftView
            environment={environment}
            config={airshiftConfig}
            onChangeConfig={setAirshiftConfig}
            comparison={comparison}
            analyzing={analyzingAirshift}
            onAskDecision={(q) => runGeminiExplanation('airshift', q)}
            decision={airshiftDecision}
            decisionLoading={decisionLoading}
            decisionError={decisionError}
            onSaveScenario={handleSaveAirshiftScenario}
            savingScenario={savingScenario}
            savedScenarios={savedScenarios}
            onDeleteScenario={async (id) => {
              const next = savedScenarios.filter((item) => item.id !== id);
              setSavedScenarios(next);
              localStorage.setItem('vayu-guest-airshift', JSON.stringify(next));
            }}
          />
        )}

        {activeTab === 'home-guard' && (
          <HomeGuardView
            environment={environment}
            household={household}
            onChangeHousehold={setHousehold}
            assessment={homeAssessment}
            onAskHomeQuestion={(q) => runGeminiExplanation('home_guard', q)}
            decision={homeDecision}
            decisionLoading={decisionLoading}
            decisionError={decisionError}
          />
        )}

        {activeTab === 'community' && (
          <CommunityAirView
            selectedCity={selectedCity}
            reports={communityReports}
            loadingReports={loadingReports}
            currentUserId={guestUid}
            communityAuthError={communityAuthError}
            communityLoadError={communityLoadError}
            onCreateReport={async (input) => {
              if (!guestUid) throw new Error(communityAuthError || 'Secure guest session is starting. Please try again shortly.');
              const report = await createCommunityReport({ ...input, uid: guestUid });
              setCommunityReports((prev) => [report, ...prev.filter((item) => item.id !== report.id)]);
            }}
            onCorroborate={async (rep) => {
              if (!guestUid) throw new Error(communityAuthError || 'Secure guest session is not ready.');
              const updated = await corroborateCommunityReport(rep, guestUid);
              setCommunityReports((prev) => prev.map((item) => item.id === rep.id ? updated : item));
            }}
          />
        )}
      </main>

      {/* Clean Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            <span className="font-display font-semibold text-slate-800">VAYU</span>
            <span className="mx-2 text-slate-300">·</span>
            <span>Every breath has a context. Every decision has an impact.</span>
          </div>
          <div className="text-slate-400">
            Environmental intelligence &amp; decision support — not medical advice.
          </div>
        </div>
      </footer>
    </div>
  );
}
