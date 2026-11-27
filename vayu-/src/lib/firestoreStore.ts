import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CommunityReportItem,
  HouseholdProfile,
  ReportCategory,
  ReportSeverity,
  RoutineActivity,
} from '../types/vayu';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

export interface SavedAirshiftRecord {
  id: string;
  uid: string;
  title: string;
  city: string;
  baselineMode: string;
  alternativeMode: string;
  baselineExposureDose: number;
  alternativeExposureDose: number;
  exposureReductionPct: number;
  emissionsAvoidedGrams: number;
  notes: string;
  createdAtIso: string;
}

export interface PersistedUserProfile {
  uid: string;
  city: string;
  lat: number;
  lng: number;
  persona: 'student' | 'commuter' | 'family' | 'custom';
  commuteDistanceKm: number;
  routine: RoutineActivity[];
  household: HouseholdProfile;
}

function generateSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
}

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export async function loadUserProfile(uid: string): Promise<PersistedUserProfile | null> {
  const path = `userProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid),
      city: String(d.city),
      lat: Number(d.lat),
      lng: Number(d.lng),
      persona: d.persona,
      commuteDistanceKm: Number(d.commuteDistanceKm),
      routine: Array.isArray(d.routine) ? d.routine : [],
      household: d.household as HouseholdProfile,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: PersistedUserProfile): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to save your routine profile.');
  const path = `userProfiles/${user.uid}`;
  const ref = doc(db, 'userProfiles', user.uid);

  try {
    const existing = await getDoc(ref);
    const sanitizedCity = profile.city.trim().slice(0, 80) || 'New Delhi';
    const boundedRoutine = profile.routine.slice(0, 12);
    const boundedDist = Math.max(0, Math.min(250, Number(profile.commuteDistanceKm) || 12));

    if (existing.exists()) {
      await setDoc(
        ref,
        {
          uid: user.uid,
          city: sanitizedCity,
          lat: Number(profile.lat),
          lng: Number(profile.lng),
          persona: profile.persona,
          commuteDistanceKm: boundedDist,
          routine: boundedRoutine,
          household: profile.household,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    } else {
      await setDoc(ref, {
        uid: user.uid,
        city: sanitizedCity,
        lat: Number(profile.lat),
        lng: Number(profile.lng),
        persona: profile.persona,
        commuteDistanceKm: boundedDist,
        routine: boundedRoutine,
        household: profile.household,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAirshiftScenario(input: {
  title: string;
  city: string;
  baselineMode: string;
  alternativeMode: string;
  baselineExposureDose: number;
  alternativeExposureDose: number;
  exposureReductionPct: number;
  emissionsAvoidedGrams: number;
  notes: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to save AIRSHIFT scenarios.');

  const id = generateSafeDocId('airshift');
  const path = `airshiftScenarios/${id}`;

  try {
    await setDoc(doc(db, 'airshiftScenarios', id), {
      uid: user.uid,
      title: input.title.trim().slice(0, 120) || 'AIRSHIFT Comparison',
      city: input.city.trim().slice(0, 80) || 'New Delhi',
      baselineMode: input.baselineMode.slice(0, 40),
      alternativeMode: input.alternativeMode.slice(0, 40),
      baselineExposureDose: Math.max(0, Math.min(100000, Number(input.baselineExposureDose) || 0)),
      alternativeExposureDose: Math.max(0, Math.min(100000, Number(input.alternativeExposureDose) || 0)),
      exposureReductionPct: Math.max(-100, Math.min(100, Number(input.exposureReductionPct) || 0)),
      emissionsAvoidedGrams: Math.max(-50000, Math.min(500000, Number(input.emissionsAvoidedGrams) || 0)),
      notes: input.notes.trim().slice(0, 400),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAirshiftScenario(id: string): Promise<void> {
  const path = `airshiftScenarios/${id}`;
  try {
    await deleteDoc(doc(db, 'airshiftScenarios', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserAirshiftScenarios(
  uid: string,
  onData: (items: SavedAirshiftRecord[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const path = 'airshiftScenarios';
  const q = query(
    collection(db, 'airshiftScenarios'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SavedAirshiftRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid),
          title: String(d.title),
          city: String(d.city),
          baselineMode: String(d.baselineMode),
          alternativeMode: String(d.alternativeMode),
          baselineExposureDose: Number(d.baselineExposureDose),
          alternativeExposureDose: Number(d.alternativeExposureDose),
          exposureReductionPct: Number(d.exposureReductionPct),
          emissionsAvoidedGrams: Number(d.emissionsAvoidedGrams),
          notes: String(d.notes ?? ''),
          createdAtIso: toIsoString(d.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onErr) onErr(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCommunityReports(
  onData: (reports: CommunityReportItem[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const path = 'communityReports';
  const q = query(
    collection(db, 'communityReports'),
    where('isPublic', '==', true),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: CommunityReportItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid),
          authorDisplayName: String(d.authorDisplayName ?? 'Resident'),
          city: String(d.city),
          areaName: String(d.areaName),
          lat: Number(d.lat),
          lng: Number(d.lng),
          category: d.category as ReportCategory,
          severity: d.severity as ReportSeverity,
          description: String(d.description),
          verificationStatus: d.verificationStatus,
          corroborationCount: Number(d.corroborationCount ?? 1),
          isPublic: Boolean(d.isPublic),
          createdAtIso: toIsoString(d.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onErr) onErr(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCommunityReport(input: {
  city: string;
  areaName: string;
  lat: number;
  lng: number;
  category: ReportCategory;
  severity: ReportSeverity;
  description: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to submit a community air observation.');

  const id = generateSafeDocId('obs');
  const path = `communityReports/${id}`;
  const rawName = (user.displayName || 'Community Observer').split(' ')[0].trim();
  const safeDisplayName = rawName.replace(/[^a-zA-Z0-9\s\-]/g, '').slice(0, 60) || 'Observer';

  const trimmedArea = input.areaName.trim().slice(0, 100);
  const trimmedDesc = input.description.trim().slice(0, 500);
  if (trimmedArea.length < 1) throw new Error('Please provide an area or landmark name.');
  if (trimmedDesc.length < 5) throw new Error('Please enter at least 5 characters describing the observation.');

  try {
    await setDoc(doc(db, 'communityReports', id), {
      uid: user.uid,
      authorDisplayName: safeDisplayName,
      city: input.city.trim().slice(0, 80) || 'New Delhi',
      areaName: trimmedArea,
      lat: Math.max(-90, Math.min(90, Number(input.lat))),
      lng: Math.max(-180, Math.min(180, Number(input.lng))),
      category: input.category,
      severity: input.severity,
      description: trimmedDesc,
      verificationStatus: 'unverified',
      corroborationCount: 1,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Atomic Batch Corroboration (Pillar 7):
 * Simultaneously creates /communityReports/{reportId}/corroborations/{uid}
 * and increments corroborationCount on /communityReports/{reportId}.
 */
export async function corroborateCommunityReport(report: CommunityReportItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to corroborate observations.');
  if (report.uid === user.uid) {
    throw new Error('You cannot corroborate your own observation.');
  }

  const path = `communityReports/${report.id}`;
  const corrRef = doc(db, 'communityReports', report.id, 'corroborations', user.uid);
  const reportRef = doc(db, 'communityReports', report.id);

  try {
    const existingCorr = await getDoc(corrRef);
    if (existingCorr.exists()) {
      throw new Error('You have already corroborated this observation.');
    }

    const nextCount = report.corroborationCount + 1;
    const nextStatus = nextCount >= 3 ? 'corroborated' : report.verificationStatus;

    const batch = writeBatch(db);
    batch.set(corrRef, {
      uid: user.uid,
      reportId: report.id,
      createdAt: serverTimestamp(),
    });
    batch.update(reportRef, {
      corroborationCount: nextCount,
      verificationStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already corroborated') || error.message.includes('cannot corroborate'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
