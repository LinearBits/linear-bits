import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { platformFetchStatus, type FetchResult } from '@linearbits/shared/api/client';

/**
 * Staff reads of the self-owned pad ML models, behind the learning API's staff
 * gate (backend/internal/domains/learning/learning/ml_gateway.go). Every route answers HTTP 200
 * with `{available:false, reason}` when the pad service is not configured or
 * fails, so a console without ML shows a notice instead of an error. Go answers
 * an empty slice as `null`; every list is normalised to `[]` here.
 */

const BASE = '/api/learning/ml/staff';

type Unavailable = { available: false; reason: string };

type MlPredictResponse = { available: true; result: unknown } | Unavailable;

type MlAnomalyPoint = {
  date: string;
  value: number;
  expected: number;
  lower: number;
  upper: number;
  z: number;
  is_anomaly: boolean;
};

type MlAnomaly = {
  date: string;
  value: number;
  expected: number;
  z: number;
  direction: 'spike' | 'drop';
};

export type MlAnomalyResult = {
  points: MlAnomalyPoint[];
  anomalies: MlAnomaly[];
  level_shift: { date: string; delta: number } | null;
  trend: 'up' | 'down' | 'flat';
};

export type MlAnomalyMetric = { metric: string; result: MlAnomalyResult };

/** A metric the gateway could not score this time (pad timeout, busy, rejected). */
type MlAnomalySkipped = { metric: string; reason: string };

type MlAnomaliesResponse =
  { available: true; metrics: MlAnomalyMetric[]; unavailable?: MlAnomalySkipped[] } | Unavailable;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A body that is not `{available:true}` reads as unavailable, with its reason. */
function unavailable(body: unknown): Unavailable | null {
  if (isRecord(body) && body.available === true) return null;
  const reason = isRecord(body) ? str(body.reason) : '';
  return { available: false, reason: reason || 'The ML service did not answer.' };
}

function mapOk<Raw, Out>(result: FetchResult<Raw>, map: (body: Raw) => Out): FetchResult<Out> {
  return result.ok ? { ok: true, status: result.status, data: map(result.data) } : result;
}

function normalisePredict(body: unknown): MlPredictResponse {
  const off = unavailable(body);
  if (off) return off;
  const record = body as Record<string, unknown>;
  if ('result' in record) return { available: true, result: record.result };
  // A gateway that answers the raw pad JSON beside `available` still renders.
  const { available: _available, module: _module, ...rest } = record;
  return { available: true, result: rest };
}

export async function predictMl(
  module: string,
  payload: unknown,
  signal?: AbortSignal,
): Promise<FetchResult<MlPredictResponse>> {
  return mapOk(
    await platformFetchStatus<unknown>(`${BASE}/predict/${encodeURIComponent(module)}`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
      ...(signal ? { signal } : {}),
    }),
    normalisePredict,
  );
}

/** One `anomaly` module answer, defensively typed; null when it has no points. */
export function anomalyResult(raw: unknown): MlAnomalyResult | null {
  if (!isRecord(raw)) return null;
  const points = list(raw.points)
    .filter(isRecord)
    .map((p) => ({
      date: str(p.date),
      value: num(p.value),
      expected: num(p.expected),
      lower: num(p.lower),
      upper: num(p.upper),
      z: num(p.z),
      is_anomaly: p.is_anomaly === true,
    }))
    .filter((p) => p.date !== '');
  if (points.length === 0) return null;
  const anomalies = list(raw.anomalies)
    .filter(isRecord)
    .map((a) => ({
      date: str(a.date),
      value: num(a.value),
      expected: num(a.expected),
      z: num(a.z),
      direction: a.direction === 'drop' ? ('drop' as const) : ('spike' as const),
    }));
  const shift = isRecord(raw.level_shift) ? raw.level_shift : null;
  return {
    points,
    anomalies,
    level_shift: shift ? { date: str(shift.date), delta: num(shift.delta) } : null,
    trend: raw.trend === 'up' || raw.trend === 'down' ? raw.trend : 'flat',
  };
}

function normaliseAnomalies(body: unknown): MlAnomaliesResponse {
  const off = unavailable(body);
  if (off) return off;
  const record = body as Record<string, unknown>;
  const metrics = list(record.metrics)
    .filter(isRecord)
    .flatMap((row) => {
      const result = anomalyResult(row.result);
      return result ? [{ metric: str(row.metric) || 'metric', result }] : [];
    });
  const skipped = list(record.unavailable)
    .filter(isRecord)
    .map((row) => ({ metric: str(row.metric), reason: str(row.reason) }))
    .filter((row) => row.metric !== '');
  return { available: true, metrics, unavailable: skipped };
}

export async function fetchMlAnomalies(days = 90): Promise<FetchResult<MlAnomaliesResponse>> {
  const span = Math.min(365, Math.max(14, Math.round(days) || 90));
  return mapOk(
    await platformFetchStatus<unknown>(`${BASE}/anomalies?days=${span}`),
    normaliseAnomalies,
  );
}

/* ---------------------------------------------------- integrations' reads */

const UNAVAILABLE_BACKOFF_MS = 5 * 60_000;
const MAX_CACHED = 100;

interface MlLabCacheState {
  quietUntil: number;
  moduleQuietUntil: Map<string, number>;
  cache: Map<string, Promise<unknown>>;
  triageQuietUntil: number;
  duplicatesQuietUntil: number;
  triageCache: Map<string, Promise<FeedbackSignals | null>>;
  duplicateCache: Map<
    string,
    { at: number; promise: Promise<FeedbackDuplicateSuggestion[] | null> }
  >;
}

const ML_LAB_TOKEN = createRuntimeToken<MlLabCacheState>('admin/ml-lab-cache');

function mlCacheOf(runtime: AppRuntime): MlLabCacheState {
  return runtime.get(ML_LAB_TOKEN, (rt) => {
    const state: MlLabCacheState = {
      quietUntil: 0,
      moduleQuietUntil: new Map(),
      cache: new Map(),
      triageQuietUntil: 0,
      duplicatesQuietUntil: 0,
      triageCache: new Map(),
      duplicateCache: new Map(),
    };
    rt.onAccountReset(() => {
      state.quietUntil = 0;
      state.moduleQuietUntil.clear();
      state.cache.clear();
      state.triageQuietUntil = 0;
      state.duplicatesQuietUntil = 0;
      state.triageCache.clear();
      state.duplicateCache.clear();
    });
    return state;
  });
}

/** Test seam: forget cached answers and any unavailability back-off. */
export function resetMlLabCache(runtime: AppRuntime): void {
  const state = mlCacheOf(runtime);
  state.quietUntil = 0;
  state.moduleQuietUntil.clear();
  state.cache.clear();
}

/**
 * A prediction for an inline integration: cached per payload, and silent —
 * null on any failure. A refused request (staff gate refusing this role,
 * route not deployed, network) quiets every integration for a few minutes, so
 * browsing the inbox does not fire a doomed request per report. An
 * `available:false` answer quiets only its own module: one untrained model
 * (item analysis) must not mute another that is live (feedback triage).
 */
export function quietPredict(
  runtime: AppRuntime,
  module: string,
  payload: unknown,
): Promise<unknown> {
  const state = mlCacheOf(runtime);
  const now = Date.now();
  if (now < state.quietUntil || now < (state.moduleQuietUntil.get(module) ?? 0)) {
    return Promise.resolve(null);
  }
  const key = `${module}\n${JSON.stringify(payload)}`;
  const hit = state.cache.get(key);
  if (hit) return hit;
  const promise = predictMl(module, payload).then(
    (res) => {
      if (res.ok && res.data.available) return res.data.result ?? null;
      const until = Date.now() + UNAVAILABLE_BACKOFF_MS;
      if (res.ok) state.moduleQuietUntil.set(module, until);
      else state.quietUntil = until;
      state.cache.delete(key);
      return null;
    },
    () => {
      state.cache.delete(key);
      return null;
    },
  );
  if (state.cache.size >= MAX_CACHED) state.cache.delete(state.cache.keys().next().value!);
  state.cache.set(key, promise);
  return promise;
}

/* ------------------------------------------------- feedback inbox reads */

/*
 * The feedback inbox's model suggestions. Served by the feedback API under the
 * inbox's own gate (backend/internal/domains/enterprise/feedback/ml.go), not the ML Lab's staff
 * gate, so a support operator who can read the inbox sees them too. The server
 * batches a page into one call per model and caches per report; this side
 * caches per report version and joins a request already in flight, so the
 * inbox row chip and the open report's chips cost one request between them.
 */
const FEEDBACK_ML_BASE = '/api/admin/feedback';
/** The triage route's per-request cap (feedback_triage's batch size). */
const FEEDBACK_TRIAGE_BATCH = 200;
const FEEDBACK_ML_MAX_CACHED = 600;
/** A possible duplicate can appear as new reports arrive; ask again after this. */
const FEEDBACK_DUPLICATE_TTL_MS = 10 * 60_000;

export type FeedbackSignals = {
  category: string;
  confidence: number;
  /** `p1` | `p2` | `p3`, or '' when the triage model did not answer. */
  priority: string;
  keywords: string[];
  top: { category: string; p: number }[];
  sentiment: { label: string; score: number } | null;
};

export type FeedbackDuplicateSuggestion = {
  id: string;
  reference: string;
  subject: string;
  status: string;
  createdAt: string;
  /** MinHash Jaccard estimate, 0..1. */
  similarity: number;
};

/** A report as the suggestions key it: its id and the version the inbox holds. */
export type FeedbackMlSubject = { id: string; updatedAt?: string | undefined };

/** Test seam: forget the feedback suggestions and their back-off. */
export function resetFeedbackMlCache(runtime: AppRuntime): void {
  const state = mlCacheOf(runtime);
  state.triageQuietUntil = 0;
  state.duplicatesQuietUntil = 0;
  state.triageCache.clear();
  state.duplicateCache.clear();
}

function subjectKey(subject: FeedbackMlSubject): string {
  return `${subject.id}@${subject.updatedAt ?? ''}`;
}

function remember<V>(map: Map<string, V>, key: string, value: V): void {
  if (map.size >= FEEDBACK_ML_MAX_CACHED) map.delete(map.keys().next().value!);
  map.set(key, value);
}

function feedbackSignals(raw: unknown): FeedbackSignals | null {
  if (!isRecord(raw)) return null;
  const mood =
    isRecord(raw.sentiment) && str(raw.sentiment.label)
      ? { label: str(raw.sentiment.label), score: num(raw.sentiment.score) }
      : null;
  const category = str(raw.category);
  if (!category && !mood) return null;
  return {
    category,
    confidence: num(raw.confidence),
    priority: str(raw.priority),
    keywords: list(raw.keywords).filter((k): k is string => typeof k === 'string'),
    top: list(raw.top)
      .filter(isRecord)
      .map((row) => ({ category: str(row.category), p: num(row.p) }))
      .filter((row) => row.category !== ''),
    sentiment: mood,
  };
}

/** One POST for a chunk of reports; null (and a back-off) when the models cannot answer. */
async function requestFeedbackTriage(
  state: MlLabCacheState,
  ids: string[],
): Promise<Map<string, FeedbackSignals> | null> {
  try {
    const res = await platformFetchStatus<unknown>(`${FEEDBACK_ML_BASE}/ml/triage`, {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    if (!res.ok || unavailable(res.data)) {
      state.triageQuietUntil = Date.now() + UNAVAILABLE_BACKOFF_MS;
      return null;
    }
    const rows: Record<string, unknown> =
      isRecord(res.data) && isRecord(res.data.rows) ? res.data.rows : {};
    const out = new Map<string, FeedbackSignals>();
    for (const id of ids) {
      const signals = feedbackSignals(rows[id]);
      if (signals) out.set(id, signals);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * The triage and sentiment models' read of each report, by id. Reports the
 * models said nothing about are absent. While the models are unavailable the
 * map is empty and nothing is asked for a few minutes, so paging through the
 * inbox never fires a doomed request per page.
 */
export async function fetchFeedbackTriage(
  reports: readonly FeedbackMlSubject[],
  runtime: AppRuntime,
): Promise<Map<string, FeedbackSignals>> {
  const state = mlCacheOf(runtime);
  const out = new Map<string, FeedbackSignals>();
  if (reports.length === 0 || Date.now() < state.triageQuietUntil) return out;
  const pending: { id: string; promise: Promise<FeedbackSignals | null> }[] = [];
  const misses: FeedbackMlSubject[] = [];
  const seen = new Set<string>();
  for (const report of reports) {
    if (!report.id || seen.has(report.id)) continue;
    seen.add(report.id);
    const hit = state.triageCache.get(subjectKey(report));
    if (hit) pending.push({ id: report.id, promise: hit });
    else misses.push(report);
  }
  for (let i = 0; i < misses.length; i += FEEDBACK_TRIAGE_BATCH) {
    const chunk = misses.slice(i, i + FEEDBACK_TRIAGE_BATCH);
    const batch = requestFeedbackTriage(
      state,
      chunk.map((report) => report.id),
    );
    for (const report of chunk) {
      const key = subjectKey(report);
      const promise = batch.then((rows) => {
        // Not cached as "nothing": asked again once the back-off passes.
        if (!rows) state.triageCache.delete(key);
        return rows?.get(report.id) ?? null;
      });
      remember(state.triageCache, key, promise);
      pending.push({ id: report.id, promise });
    }
  }
  const settled = await Promise.all(pending.map((row) => row.promise));
  pending.forEach((row, i) => {
    const signals = settled[i];
    if (signals) out.set(row.id, signals);
  });
  return out;
}

function duplicateSuggestions(body: unknown): FeedbackDuplicateSuggestion[] {
  const raw = isRecord(body) ? body.matches : null;
  return list(raw)
    .filter(isRecord)
    .map((row) => ({
      id: str(row.id),
      reference: str(row.reference),
      subject: str(row.subject),
      status: str(row.status),
      createdAt: str(row.createdAt),
      similarity: Math.min(1, Math.max(0, num(row.similarity))),
    }))
    .filter((row) => row.id !== '' && row.reference !== '' && row.similarity > 0);
}

/**
 * Earlier reports the neardup model reads as this one, most similar first;
 * null when the model is unavailable. Cached per report version for a few
 * minutes, since new reports can change the answer.
 */
export function fetchFeedbackDuplicates(
  report: FeedbackMlSubject,
  runtime: AppRuntime,
): Promise<FeedbackDuplicateSuggestion[] | null> {
  const state = mlCacheOf(runtime);
  const now = Date.now();
  if (!report.id || now < state.duplicatesQuietUntil) return Promise.resolve(null);
  const key = subjectKey(report);
  const hit = state.duplicateCache.get(key);
  if (hit && now - hit.at < FEEDBACK_DUPLICATE_TTL_MS) return hit.promise;
  const promise = platformFetchStatus<unknown>(
    `${FEEDBACK_ML_BASE}/${encodeURIComponent(report.id)}/possible-duplicates`,
  ).then(
    (res) => {
      if (res.ok && !unavailable(res.data)) return duplicateSuggestions(res.data);
      state.duplicatesQuietUntil = Date.now() + UNAVAILABLE_BACKOFF_MS;
      state.duplicateCache.delete(key);
      return null;
    },
    () => {
      state.duplicateCache.delete(key);
      return null;
    },
  );
  remember(state.duplicateCache, key, { at: now, promise });
  return promise;
}
