/**
 * Runtime percentile for an accepted submission — the wire contract in one file.
 *
 * Same shape and the same reasons as platform/api/submissions: the transport is
 * injected so `lib` never reaches into `platform`, and the parser is deliberately
 * liberal because the Go endpoint is being written in parallel with this client.
 *
 * Two answers are load-bearing and must stay distinct:
 *   - `insufficient-sample` — the server ranked nothing because too few accepted
 *     submissions exist. The UI says so; it must not fall back to a made-up
 *     number, and it must not silently disappear either.
 *   - `null` — the server could not be read at all (offline, signed out, 5xx).
 *
 * What is being ranked is the CLIENT-measured wall time a submission reported
 * (see platform/api/submissions: request-to-response, compile and network included),
 * not sandbox execution time. Any label the UI puts on this has to say that.
 */

import { isRecord } from '@/lib/utils/isRecord';

interface RuntimePercentileRanked {
  status: 'ranked';
  /** 0–100: the share of compared submissions this one was at least as fast as. */
  percentile: number;
  /** How many submissions the server compared against, including this one. */
  sampleSize: number;
}

interface RuntimePercentileTooFew {
  status: 'insufficient-sample';
  sampleSize: number;
  /** Server's own threshold when it states one; 0 when it does not. */
  required: number;
}

export type RuntimePercentile = RuntimePercentileRanked | RuntimePercentileTooFew;

interface RuntimePercentileQuery {
  itemId: string;
  language: string;
  /** Wall time the client measured for the accepted suite. */
  runtimeMs: number;
  /** Preferred key when the write handed one back; the item query is the fallback. */
  submissionId?: string;
}

export interface RuntimePercentileTransport {
  get(path: string, signal?: AbortSignal): Promise<unknown>;
}

export interface RuntimePercentileApi {
  /** null means "could not read the server", never "nobody else has solved this". */
  read(query: RuntimePercentileQuery, signal?: AbortSignal): Promise<RuntimePercentile | null>;
}

function readNumber(source: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    // A percentile arriving as "82.4" is drift, not an outage.
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

/** The verdict word, wherever the server put it: `status` or Go's `reason`. */
function readStatus(source: Record<string, unknown>): string {
  for (const key of ['status', 'reason']) {
    const value = source[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim().toLowerCase();
  }
  return '';
}

function readFlag(source: Record<string, unknown>, ...keys: string[]): boolean | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'boolean') return value;
  }
  return null;
}

/**
 * Percentiles arrive as 0–1 from some servers and 0–100 from others. Exactly `1`
 * is ambiguous between the two, and the readings are not equally bad: reading a
 * 0–100 `1` as a fraction would print "faster than 100%" to someone in the
 * slowest percentile. Only a value strictly inside (0, 1) is rescaled, so the
 * ambiguous case understates instead of flattering.
 */
function normalizePercentile(value: number): number {
  const scaled = value > 0 && value < 1 ? value * 100 : value;
  return Math.min(100, Math.max(0, Math.round(scaled)));
}

const TOO_FEW_STATUSES = new Set([
  'insufficient-sample',
  'insufficient_sample',
  'insufficient',
  'too-few',
  'too_few',
  'not-enough-data',
  'unranked',
  // The Go handler spells its refusals in `reason` (problem_stats_api.go).
  'sample_too_small',
  'no_stats',
]);

/**
 * Refusals that are not about the sample at all: the submission was not accepted,
 * or it never reported a runtime. "Not enough submissions yet to rank this" would
 * be a false explanation, so these read as "no comparison" and render nothing.
 */
const NOT_RANKABLE_STATUSES = new Set(['not_accepted', 'no_runtime']);

export function parseRuntimePercentile(body: unknown): RuntimePercentile | null {
  const source = isRecord(body) && isRecord(body.percentile) ? body.percentile : body;
  if (!isRecord(source)) return null;
  const sampleSize =
    readNumber(source, 'sampleSize', 'sample_size', 'samples', 'count', 'total', 'n') ?? 0;
  const required = readNumber(source, 'required', 'minSample', 'min_sample', 'threshold') ?? 0;
  const status = readStatus(source);
  const ranked = readFlag(source, 'ranked', 'hasEnoughData', 'has_enough_data', 'enoughData');

  if (NOT_RANKABLE_STATUSES.has(status)) return null;
  if (TOO_FEW_STATUSES.has(status) || ranked === false) {
    return { status: 'insufficient-sample', sampleSize, required };
  }
  // `beatsPct` is the Go field: the share of accepted submissions this one was
  // faster than, which is the same quantity the other spellings carry.
  const raw = readNumber(
    source,
    'percentile',
    'beatsPct',
    'beats_pct',
    'runtimePercentile',
    'runtime_percentile',
    'pct',
  );
  // No number and no explicit verdict is not a ranking. Reporting it as one would
  // put an invented percentile on screen, which is the failure mode to avoid.
  if (raw === null) {
    return status || ranked !== null || sampleSize > 0
      ? { status: 'insufficient-sample', sampleSize, required }
      : null;
  }
  return { status: 'ranked', percentile: normalizePercentile(raw), sampleSize };
}

export function createRuntimePercentileApi(
  transport: RuntimePercentileTransport,
): RuntimePercentileApi {
  return {
    async read(query, signal) {
      const itemId = query.itemId.trim();
      if (!itemId) return null;
      const submissionId = query.submissionId?.trim();
      const language = query.language.trim().toLowerCase();
      // A runtime is only comparable within one language, so the server refuses
      // the item query without one. Asking anyway would spend a round-trip to be
      // told that; there is simply no comparison to make.
      if (!submissionId && !language) return null;
      // A NaN/Infinity runtime would go out as `runtimeMs=NaN` and be ranked as
      // garbage (or rejected); there is nothing measurable to compare.
      if (!submissionId && !Number.isFinite(query.runtimeMs)) return null;
      // Routes and parameter names are the Go handler's
      // (learning/problem_stats_api.go): the item-query read lives under
      // problem-stats and names the problem `problemId`, and BOTH reads sit
      // behind the /api/learning prefix the whole learning service registers.
      const path = submissionId
        ? `/api/learning/submissions/${encodeURIComponent(submissionId)}/percentile`
        : `/api/learning/problem-stats/percentile?${new URLSearchParams({
            problemId: itemId,
            language,
            runtimeMs: String(Math.max(0, Math.round(query.runtimeMs))),
          }).toString()}`;
      const body = await transport.get(path, signal);
      return body === null ? null : parseRuntimePercentile(body);
    },
  };
}
