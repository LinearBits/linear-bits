import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { isRecord } from '@/lib/utils/isRecord';
import { getPlatformFetchAudienceKey, platformFetchResult } from './platformClient';

/**
 * Learn's ML gateway (`/api/learning/ml/...`).
 *
 * Insights are Pro personalization served by pad: the server injects the
 * learner's own evidence (attempts, active days, attempt times) and only
 * allow-listed client keys pass. Tools are signed-in, metered utilities over
 * text the learner supplies, and never reach pad: the gateway answers
 * `approach`, `complexity` and `autotag` with the learner's own AI provider key
 * (or the platform key for staff), and `codelang` with a Go keyword check.
 * Both answer HTTP 200 with `{available, module, result}` or
 * `{available:false, reason}`; every caller treats "not available" as "render
 * nothing", so a transport failure folds into the same shape here.
 */

const INSIGHT_MODULES = ['study_time', 'plan_pacing'] as const;

const TOOL_MODULES = ['approach', 'complexity', 'codelang', 'autotag'] as const;

export type MlInsightModule = (typeof INSIGHT_MODULES)[number];
export type MlToolModule = (typeof TOOL_MODULES)[number];
export type MlRouteKind = 'insights' | 'tools';

/* ------------------------------------------------------------------ payloads */

export interface PlanPacingPayload {
  total_items: number;
  completed_at: string[];
  started_at: string;
  target_date?: string;
  today?: string;
}

interface MlInsightPayloads {
  study_time: { tz_offset_minutes?: number };
  plan_pacing: PlanPacingPayload;
}

interface CodePayload {
  code: string;
  lang?: string;
}

interface MlToolPayloads {
  approach: CodePayload;
  complexity: CodePayload;
  codelang: { code: string };
  autotag: ({ text: string } | { title: string; body: string }) & { top_k?: number };
}

/* ------------------------------------------------------------------ results */

export interface StudyTimeResult {
  top_slots: { weekday: number; hour: number; share: number }[];
  reminder_hour_local: number;
  confidence: number;
}

export interface PlanPacingResult {
  items_per_week: number;
  remaining: number;
  eta_date: string | null;
  eta_p10_date: string | null;
  eta_p90_date: string | null;
  p_on_track: number | null;
  status: 'ahead' | 'on_track' | 'behind' | 'done' | 'unknown';
}

export interface ApproachResult {
  approach: string;
  confidence: number;
  top: { approach: string; p: number }[];
  signals: string[];
}

export interface ComplexityResult {
  time: string;
  confidence: number;
  top: { label: string; p: number }[];
  space?: string | null;
}

export interface CodeLangResult {
  lang: string;
  confidence: number;
  top: { lang: string; p: number }[];
}

interface AutotagResult {
  tags: { tag: string; p: number }[];
  threshold_hits: string[];
}

interface MlInsightResults {
  study_time: StudyTimeResult;
  plan_pacing: PlanPacingResult;
}

interface MlToolResults {
  approach: ApproachResult;
  complexity: ComplexityResult;
  codelang: CodeLangResult;
  autotag: AutotagResult;
}

/** Payload / result for a module of either route, keyed by route kind. */
export type MlPayload<K extends MlRouteKind, M> = K extends 'insights'
  ? M extends MlInsightModule
    ? MlInsightPayloads[M]
    : never
  : M extends MlToolModule
    ? MlToolPayloads[M]
    : never;

export type MlResult<K extends MlRouteKind, M> = K extends 'insights'
  ? M extends MlInsightModule
    ? MlInsightResults[M]
    : never
  : M extends MlToolModule
    ? MlToolResults[M]
    : never;

/**
 * `transient` marks an answer the gateway never gave (offline, 5xx, a sign-in
 * flip mid-request): it is not cached, so the next mount asks again. A real
 * `available:false` (pad off, no AI key, meter spent) is cached for the TTL so
 * a page that remounts does not spend the meter re-learning the same refusal.
 */
export type MlOutcome<T> =
  | { available: true; module: string; result: T }
  | { available: false; reason: string; transient?: boolean };

/* ------------------------------------------------------------------ transport */

/** Server caps: tools pass at most 64 KiB; insights carry small client keys only. */
const MAX_BODY_BYTES = 64 * 1024;
const ML_CACHE_TTL_MS = 3 * 60 * 1_000;

interface MlCacheState {
  readonly cache: AsyncLruCache<string, MlOutcome<unknown>>;
  audience: string;
  readonly serviceRefusals: Map<MlRouteKind, { reason: string; until: number }>;
}

const ML_STATE_TOKEN = createRuntimeToken<MlCacheState>('platform/api/mlApi');

function mlCacheStateFor(runtime: AppRuntime): MlCacheState {
  return runtime.get(ML_STATE_TOKEN, (rt) => {
    const state: MlCacheState = {
      cache: new AsyncLruCache<string, MlOutcome<unknown>>({
        maxResolved: 48,
        ttlMs: ML_CACHE_TTL_MS,
        keep: (outcome) => outcome.available || !outcome.transient,
      }),
      audience: '',
      serviceRefusals: new Map(),
    };
    rt.onAccountReset(() => {
      state.cache.clear();
      state.serviceRefusals.clear();
      state.audience = '';
    });
    return state;
  });
}

/**
 * Gateway refusals that hold for every module and payload of the routes named,
 * not just the one asked (ml_gateway_learner.go): only insights call Pad, while
 * the per-account meter is shared by both routes. Without this each new
 * problem, query or failed run would re-learn the same "no" with a request of
 * its own.
 */
const SERVICE_WIDE_REFUSALS: ReadonlyMap<string, readonly MlRouteKind[]> = new Map([
  ['pad ML service not configured', ['insights']],
  ['daily model budget reached', ['insights', 'tools']],
]);

/**
 * Keyed by the platform audience, so a sign-out or account switch (which bumps
 * the audience) drops every answer computed from the previous learner's data.
 */
function mlCacheKey(state: MlCacheState, kind: MlRouteKind, module: string, body: string): string {
  const audience = getPlatformFetchAudienceKey();
  if (audience !== state.audience) {
    state.cache.clear();
    state.serviceRefusals.clear();
    state.audience = audience;
  }
  return `${audience}\0${kind}\0${module}\0${body}`;
}

function noteServiceRefusal<T>(
  state: MlCacheState,
  outcome: MlOutcome<T>,
  audience: string,
): MlOutcome<T> {
  const kinds = outcome.available ? undefined : SERVICE_WIDE_REFUSALS.get(outcome.reason);
  if (!outcome.available && kinds && audience === state.audience) {
    const refusal = { reason: outcome.reason, until: Date.now() + ML_CACHE_TTL_MS };
    for (const kind of kinds) state.serviceRefusals.set(kind, refusal);
  }
  return outcome;
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function transientStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

function parseEnvelope<T>(data: unknown, module: string): MlOutcome<T> {
  if (!isRecord(data)) return { available: false, reason: 'malformed_response', transient: true };
  if (data.available === true) {
    if (!isRecord(data.result)) return { available: false, reason: 'malformed_response' };
    return {
      available: true,
      module: typeof data.module === 'string' ? data.module : module,
      result: data.result as T,
    };
  }
  const reason = typeof data.reason === 'string' && data.reason ? data.reason : 'unavailable';
  return { available: false, reason };
}

async function postMl<T>(kind: MlRouteKind, module: string, body: string): Promise<MlOutcome<T>> {
  try {
    const res = await platformFetchResult<unknown>(
      `/api/learning/ml/${kind}/${encodeURIComponent(module)}`,
      { method: 'POST', body },
    );
    if (!res.ok) {
      const reason = res.reason === 'audience-changed' ? 'audience_changed' : `http_${res.status}`;
      return {
        available: false,
        reason,
        ...(res.reason === 'audience-changed' || transientStatus(res.status)
          ? { transient: true }
          : {}),
      };
    }
    return parseEnvelope<T>(res.data, module);
  } catch {
    return { available: false, reason: 'network_error', transient: true };
  }
}

function requestMl<T>(
  kind: MlRouteKind,
  module: string,
  payload: unknown,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<MlOutcome<T>> {
  const allowed: readonly string[] = kind === 'insights' ? INSIGHT_MODULES : TOOL_MODULES;
  if (!allowed.includes(module)) {
    return Promise.resolve({ available: false, reason: 'unknown_module' });
  }
  let body: string;
  try {
    body = JSON.stringify(payload ?? {});
  } catch {
    return Promise.resolve({ available: false, reason: 'invalid_payload' });
  }
  if (byteLength(body) > MAX_BODY_BYTES) {
    return Promise.resolve({ available: false, reason: 'payload_too_large' });
  }
  const state = mlCacheStateFor(runtime);
  const key = mlCacheKey(state, kind, module, body);
  const refusal = state.serviceRefusals.get(kind);
  if (refusal && Date.now() < refusal.until) {
    return Promise.resolve({ available: false, reason: refusal.reason });
  }
  const audience = state.audience;
  return state.cache.getOrLoad(key, () =>
    postMl<unknown>(kind, module, body).then((outcome) =>
      noteServiceRefusal(state, outcome, audience),
    ),
  ) as Promise<MlOutcome<T>>;
}

/** Personal insight for the signed-in Pro learner; evidence is injected server-side. */
export function fetchMlInsight<M extends MlInsightModule>(
  module: M,
  payload: MlInsightPayloads[M],
  runtime: AppRuntime = currentAppRuntime(),
): Promise<MlOutcome<MlInsightResults[M]>> {
  return requestMl<MlInsightResults[M]>('insights', module, payload, runtime);
}

/** Text/code tool for any signed-in learner (metered, not Pro-gated). */
export function fetchMlTool<M extends MlToolModule>(
  module: M,
  payload: MlToolPayloads[M],
  runtime: AppRuntime = currentAppRuntime(),
): Promise<MlOutcome<MlToolResults[M]>> {
  return requestMl<MlToolResults[M]>('tools', module, payload, runtime);
}

/** @internal test-only */
export function resetMlCacheForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = mlCacheStateFor(runtime);
  state.cache.clear();
  state.audience = '';
  state.serviceRefusals.clear();
}
