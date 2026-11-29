import {
  Timestamp,
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { CommunityReportItem } from '../types/vayu';
import { db, firebaseConfigured } from './firebase';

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

function toIsoString(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

/** Public community observations are readable without requiring an account. */
export function subscribeCommunityReports(
  onData: (reports: CommunityReportItem[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  if (!firebaseConfigured) {
    onErr?.(new Error('Firebase web app settings are missing from the Netlify build environment.'));
    return () => undefined;
  }
  // Single-field filter + client-side sort avoids requiring a composite index.
  const q = query(
    collection(db, 'communityReports'),
    where('isPublic', '==', true)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: CommunityReportItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid ?? ''),
          authorDisplayName: String(d.authorDisplayName ?? 'Resident'),
          city: String(d.city ?? ''),
          areaName: String(d.areaName ?? ''),
          lat: Number(d.lat),
          lng: Number(d.lng),
          category: d.category as CommunityReportItem['category'],
          severity: d.severity as CommunityReportItem['severity'],
          description: String(d.description ?? ''),
          verificationStatus: d.verificationStatus,
          corroborationCount: Number(d.corroborationCount ?? 1),
          isPublic: Boolean(d.isPublic),
          createdAtIso: toIsoString(d.createdAt),
        };
      });
      items.sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
      onData(items);
    },
    (error) => {
      onErr?.(error);
      console.warn('Community reports could not be loaded:', error);
    }
  );
}


export interface CreateCommunityReportInput {
  uid: string;
  city: string;
  areaName: string;
  lat: number;
  lng: number;
  category: CommunityReportItem['category'];
  severity: CommunityReportItem['severity'];
  description: string;
}

/** Publish a validated public observation using the invisible anonymous guest identity. */
export async function createCommunityReport(input: CreateCommunityReportInput): Promise<CommunityReportItem> {
  const city = input.city.trim().slice(0, 80);
  const areaName = input.areaName.trim().slice(0, 100);
  const description = input.description.trim().slice(0, 500);
  if (!input.uid) throw new Error('Guest session is not ready. Please wait a moment and try again.');
  if (city.length < 2 || areaName.length < 2 || description.length < 5) {
    throw new Error('Enter a city, area name and a factual description of at least 5 characters.');
  }
  if (!Number.isFinite(input.lat) || input.lat < -90 || input.lat > 90 ||
      !Number.isFinite(input.lng) || input.lng < -180 || input.lng > 180) {
    throw new Error('The selected map coordinates are invalid. Choose the report location again.');
  }

  const now = new Date();
  const ref = await addDoc(collection(db, 'communityReports'), {
    uid: input.uid,
    authorDisplayName: 'Community member',
    city,
    areaName,
    lat: input.lat,
    lng: input.lng,
    category: input.category,
    severity: input.severity,
    description,
    verificationStatus: 'unverified',
    corroborationCount: 1,
    isPublic: true,
    createdAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    uid: input.uid,
    authorDisplayName: 'Community member',
    city,
    areaName,
    lat: input.lat,
    lng: input.lng,
    category: input.category,
    severity: input.severity,
    description,
    verificationStatus: 'unverified',
    corroborationCount: 1,
    isPublic: true,
    createdAtIso: now.toISOString(),
  };
}

/** Add one corroboration per anonymous guest, atomically with the report count. */
export async function corroborateCommunityReport(report: CommunityReportItem, uid: string): Promise<CommunityReportItem> {
  if (!uid) throw new Error('Guest session is not ready. Please wait and try again.');
  if (!report.isPublic || report.id.startsWith('local-report-')) {
    throw new Error('This observation is stored only on the original device and cannot be corroborated publicly.');
  }
  if (report.uid === uid) throw new Error('You cannot corroborate your own observation.');

  const reportRef = doc(db, 'communityReports', report.id);
  const corroborationRef = doc(db, 'communityReports', report.id, 'corroborations', uid);
  return runTransaction(db, async (transaction) => {
    const [reportSnap, corroborationSnap] = await Promise.all([
      transaction.get(reportRef),
      transaction.get(corroborationRef),
    ]);
    if (!reportSnap.exists()) throw new Error('This community observation no longer exists.');
    if (corroborationSnap.exists()) throw new Error('You have already corroborated this observation.');

    const current = reportSnap.data();
    if (current.uid === uid) throw new Error('You cannot corroborate your own observation.');
    const nextCount = Number(current.corroborationCount ?? 1) + 1;
    transaction.set(corroborationRef, {
      uid,
      reportId: report.id,
      createdAt: serverTimestamp(),
    });
    transaction.update(reportRef, {
      corroborationCount: nextCount,
      verificationStatus: 'corroborated',
      updatedAt: serverTimestamp(),
    });

    return {
      ...report,
      corroborationCount: nextCount,
      verificationStatus: 'corroborated',
    };
  });
}
