import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { LogOut, User as UserIcon } from 'lucide-react';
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
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  corroborateCommunityReport,
  createCommunityReport,
  deleteAirshiftScenario,
  loadUserProfile,
  saveAirshiftScenario,
  saveUserProfile,
  subscribeCommunityReports,
  subscribeUserAirshiftScenarios,
  type SavedAirshiftRecord,
} from './lib/firestoreStore';
import { OverviewView } from './components/OverviewView';
import { YourDayView } from './components/YourDayView';
import { AirShiftView } from './components/AirShiftView';
import { HomeGuardView } from './components/HomeGuardView';
import { CommunityAirView } from './components/CommunityAirView';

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
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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

  // Listen for Google Maps Demo Key quota exceeded events
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Firebase Authentication listener + User Profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const profile = await loadUserProfile(nextUser.uid);
          if (profile) {
            setPersona(profile.persona);
            if (profile.routine.length > 0) setRoutine(profile.routine);
            if (profile.household) setHousehold(profile.household);
            setAirshiftConfig((prev) => ({
              ...prev,
              commuteDistanceKm: profile.commuteDistanceKm || prev.commuteDistanceKm,
            }));
            const matchedCity = CITY_PRESETS.find((c) => c.name === profile.city);
            if (matchedCity) {
              setSelectedCity(matchedCity);
            } else {
              setSelectedCity({
                id: 'custom',
                name: profile.city,
                region: 'Saved location',
                lat: profile.lat,
                lng: profile.lng,
                timezone: 'auto',
              });
            }
          }
        } catch {
          // Non-fatal if user has no profile yet
        }
      } else {
        setSavedScenarios([]);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to owner's saved AIRSHIFT scenarios when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeUserAirshiftScenarios(
      user.uid,
      (items) => setSavedScenarios(items),
      () => setSavedScenarios([])
    );
    return () => unsub();
  }, [authReady, user]);

  // Subscribe to public Community Air Network reports
  useEffect(() => {
    setLoadingReports(true);
    const unsub = subscribeCommunityReports(
      (items) => {
        setCommunityReports(items);
        setLoadingReports(false);
      },
      () => {
        setLoadingReports(false);
      }
    );
    return () => unsub();
  }, []);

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
      const json = await res.json();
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
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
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
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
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

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    setSaveProfileMsg(null);
    try {
      await saveUserProfile({
        uid: user.uid,
        city: selectedCity.name,
        lat: selectedCity.lat,
        lng: selectedCity.lng,
        persona,
        commuteDistanceKm: airshiftConfig.commuteDistanceKm,
        routine,
        household,
      });
      setSaveProfileMsg('Routine & household profile saved to Firestore.');
      setTimeout(() => setSaveProfileMsg(null), 3500);
    } catch (err) {
      setSaveProfileMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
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
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const parsed = json as ExplainableDecision;
      if (mode === 'routine') setRoutineDecision(parsed);
      else if (mode === 'airshift') setAirshiftDecision(parsed);
      else setHomeDecision(parsed);
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : 'Failed to generate explainable decision.'
      );
    } finally {
      setDecisionLoading(false);
    }
  };

  const handleSaveAirshiftScenario = async (title: string, notes: string) => {
    if (!comparison || !environment) return;
    setSavingScenario(true);
    try {
      await saveAirshiftScenario({
        title,
        city: environment.city,
        baselineMode: airshiftConfig.baselineCommuteMode,
        alternativeMode: airshiftConfig.alternativeCommuteMode,
        baselineExposureDose: comparison.personalExposure.baselineDailyDoseUg,
        alternativeExposureDose: comparison.personalExposure.alternativeDailyDoseUg,
        exposureReductionPct: comparison.personalExposure.reductionPct,
        emissionsAvoidedGrams: comparison.environmentalImpact.co2AvoidedGramsPerDay,
        notes,
      });
    } finally {
      setSavingScenario(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F7] text-[#0F172A]">
      {/* Google Maps Platform Demo Key Quota Banner (Case A — Required) */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6E6E] rounded"
          >
            VAYU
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

          {/* Zone 3: Single Primary Account Action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                title="Sign out"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200/80 transition-colors whitespace-nowrap shrink-0"
              >
                <UserIcon className="w-3.5 h-3.5 text-[#0D6E6E]" />
                <span className="max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0D6E6E] rounded-lg hover:bg-[#0A5656] transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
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

      {authError && (
        <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="bg-white border border-red-200 rounded-lg px-4 py-2.5 text-xs text-red-700 flex items-center justify-between">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="font-medium underline ml-4"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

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
            isSignedIn={Boolean(user)}
            onRequestSignIn={() => void handleSignIn()}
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
            isSignedIn={Boolean(user)}
            onRequestSignIn={() => void handleSignIn()}
            onSaveScenario={handleSaveAirshiftScenario}
            savingScenario={savingScenario}
            savedScenarios={savedScenarios}
            onDeleteScenario={async (id) => {
              await deleteAirshiftScenario(id);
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
            currentUserId={user?.uid ?? null}
            onRequestSignIn={() => void handleSignIn()}
            onCreateReport={async (input) => {
              await createCommunityReport(input);
            }}
            onCorroborate={async (rep) => {
              await corroborateCommunityReport(rep);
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
