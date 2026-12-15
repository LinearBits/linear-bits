import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { pullEnrollments, pushEnrollments, type EnrollmentRow } from '@/platform';
import { readStorageJson } from '@/store/persistence/storage';
import { clampedIsoDate } from '@/store/persistence/normalize';

export interface EnrollmentRecord {
  courseId: string;
  enrolledAt: number;
  lastItemId?: string;
  progress: number;
  completedAt?: number;
  updatedAt: number;
}

export interface EnrollmentsData {
  byCourse: Record<string, EnrollmentRecord>;
}

const KEY = STORAGE_KEYS.LEARNER_ENROLLMENTS;
const EMPTY: EnrollmentsData = { byCourse: {} };

function isEnrollmentRecord(v: unknown): v is EnrollmentRecord {
  if (!v || typeof v !== 'object') return false;
  const e = v as EnrollmentRecord;
  return (
    typeof e.courseId === 'string' &&
    typeof e.enrolledAt === 'number' &&
    typeof e.progress === 'number' &&
    typeof e.updatedAt === 'number'
  );
}

function isEnrollmentsData(v: unknown): v is EnrollmentsData {
  if (!v || typeof v !== 'object') return false;
  const by = (v as EnrollmentsData).byCourse;
  return !!by && typeof by === 'object' && Object.values(by).every(isEnrollmentRecord);
}

function load(): EnrollmentsData {
  return readStorageJson(KEY, EMPTY, isEnrollmentsData);
}

function parseIso(iso?: string): number | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : undefined;
}

function rowsToData(rows: EnrollmentRow[]): EnrollmentsData {
  const byCourse: Record<string, EnrollmentRecord> = {};
  for (const row of rows) {
    const courseId = row.courseId.trim();
    if (!courseId) continue;
    const enrolledAt = parseIso(row.enrolledAt) ?? Date.now();
    const updatedAt = parseIso(row.updatedAt) ?? enrolledAt;
    const completedAt = parseIso(row.completedAt);
    const record: EnrollmentRecord = {
      courseId,
      enrolledAt,
      progress: Math.max(0, Math.min(1, row.progress ?? 0)),
      updatedAt,
    };
    if (row.lastItemId) record.lastItemId = row.lastItemId;
    if (completedAt != null) record.completedAt = completedAt;
    byCourse[courseId] = record;
  }
  return { byCourse };
}

function dataToRows(data: EnrollmentsData): EnrollmentRow[] {
  return Object.values(data.byCourse).map((e) => ({
    courseId: e.courseId,
    enrolledAt: clampedIsoDate(e.enrolledAt),
    progress: e.progress,
    updatedAt: clampedIsoDate(e.updatedAt),
    ...(e.lastItemId ? { lastItemId: e.lastItemId } : {}),
    ...(e.completedAt != null ? { completedAt: clampedIsoDate(e.completedAt) } : {}),
  }));
}

function mergeRecord(a: EnrollmentRecord, b: EnrollmentRecord): EnrollmentRecord {
  const later = b.updatedAt >= a.updatedAt ? b : a;
  const out: EnrollmentRecord = {
    courseId: a.courseId,
    enrolledAt: Math.min(a.enrolledAt, b.enrolledAt),
    progress: Math.max(a.progress, b.progress),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
  const lastItemId = later.lastItemId ?? a.lastItemId;
  if (lastItemId) out.lastItemId = lastItemId;
  if (a.completedAt != null || b.completedAt != null) {
    out.completedAt = Math.min(a.completedAt ?? Infinity, b.completedAt ?? Infinity);
  }
  return out;
}

function mergeEnrollments(local: EnrollmentsData, remote: EnrollmentsData): EnrollmentsData {
  const byCourse = { ...local.byCourse };
  for (const [id, r] of Object.entries(remote.byCourse)) {
    byCourse[id] = byCourse[id] ? mergeRecord(byCourse[id], r) : r;
  }
  return { byCourse };
}

const enrollmentsSync = createServerSync<EnrollmentsData>({
  key: KEY,
  hydratePriority: 3,
  empty: EMPTY,
  pull: async () => {
    const pulled = await pullEnrollments();
    if (!pulled.ok) return null;
    return rowsToData(pulled.data ?? []);
  },
  push: (data, opts) => pushEnrollments(dataToRows(data), opts),
  merge: mergeEnrollments,
  fromPushValue: (raw) => (Array.isArray(raw) ? rowsToData(raw as EnrollmentRow[]) : null),
});

const store = createSyncStore<EnrollmentsData>(KEY, load, enrollmentsSync.save);
enrollmentsSync.attach(store);

export function useEnrollments(): EnrollmentsData {
  return store.use();
}

export function enrollmentsSnapshot(): EnrollmentsData {
  return store.get();
}

export function enrollmentsToRows(data: EnrollmentsData): EnrollmentRow[] {
  return dataToRows(data);
}

export function upsertEnrollment(
  courseId: string,
  patch: Partial<Omit<EnrollmentRecord, 'courseId' | 'enrolledAt'>> & { progress?: number },
): void {
  const id = courseId.trim();
  if (!id) return;
  const now = Date.now();
  store.update((d) => {
    const prev = d.byCourse[id];
    const next: EnrollmentRecord = {
      courseId: id,
      enrolledAt: prev?.enrolledAt ?? now,
      progress: Math.max(prev?.progress ?? 0, patch.progress ?? 0),
      updatedAt: now,
    };
    const lastItemId = patch.lastItemId ?? prev?.lastItemId;
    if (lastItemId) next.lastItemId = lastItemId;
    const completedAt = patch.completedAt ?? prev?.completedAt;
    if (completedAt != null) next.completedAt = completedAt;
    return { byCourse: { ...d.byCourse, [id]: next } };
  });
}
