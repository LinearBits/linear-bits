/**
 * Durable submission history — the wire contract in one file.
 *
 * Everything that knows the endpoint shapes lives here so a contract change is a
 * one-file edit. The transport is injected rather than imported: this module sits
 * in `lib`, which must not reach into `platform`, and the indirection also means
 * the parsing can be tested without a network.
 *
 * The parsers are deliberately liberal. The Go endpoints are being written in
 * parallel with this client, so a field arriving as `problemId` instead of
 * `itemId`, or a list wrapped under a different key, degrades to a usable row
 * instead of a crashed panel. A row that cannot be identified at all is dropped.
 */

import { isRecord } from '@/lib/utils/isRecord';

export interface SubmissionRecord {
  id: string;
  itemId: string;
  language: string;
  /** Judge verdict as the server spelled it; the UI narrows and labels it. */
  verdict: string;
  passed: number;
  total: number;
  /** What the client measured end to end, not sandbox execution time. */
  runtimeMs: number;
  createdAt: string;
}

interface SubmissionDetail extends SubmissionRecord {
  code: string;
}

interface NewSubmission {
  id?: string;
  itemId: string;
  language: string;
  verdict: string;
  passed: number;
  total: number;
  runtimeMs: number;
  code: string;
  contentVersion: string;
}

/**
 * Minimal transport surface; `platform` supplies the real one. A `null` body means
 * the server could not be read (offline, signed out, 5xx) — never "empty history".
 */
export interface SubmissionsTransport {
  get(path: string, signal?: AbortSignal): Promise<unknown>;
  post(path: string, body: unknown): Promise<boolean>;
}

export interface SubmissionsApi {
  /** Returns false when the write did not reach the server (offline, signed out, 5xx). */
  record(input: NewSubmission): Promise<boolean>;
  /** null means "could not read the server", distinct from an empty history. */
  list(itemId: string, limit?: number, signal?: AbortSignal): Promise<SubmissionRecord[] | null>;
  detail(id: string, signal?: AbortSignal): Promise<SubmissionDetail | null>;
}

function readString(source: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value !== '') return value;
  }
  return '';
}

function readNumber(source: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return 0;
}

/**
 * Verdict spellings, both directions.
 *
 * The runner's vocabulary is hyphenated (`run-studio/runVerdict.ts`) and the
 * column's is the snake_case set in `problem_submissions.verdict`. The server
 * normalizes anything it does not recognise to `error`, so sending the runner's
 * own spelling would store every wrong answer as a generic failure, and reading
 * the column back raw would leave the history popover unable to label a row.
 */
const VERDICT_TO_WIRE: Record<string, string> = {
  accepted: 'accepted',
  'wrong-answer': 'wrong_answer',
  'runtime-error': 'runtime_error',
  'compile-error': 'compile_error',
  'time-limit-exceeded': 'timeout',
  'internal-error': 'error',
};

const VERDICT_FROM_WIRE: Record<string, string> = {
  accepted: 'accepted',
  wrong_answer: 'wrong-answer',
  runtime_error: 'runtime-error',
  compile_error: 'compile-error',
  timeout: 'time-limit-exceeded',
  error: 'internal-error',
};

function parseSubmissionRecord(value: unknown): SubmissionRecord | null {
  if (!isRecord(value)) return null;
  const id = readString(value, 'id', 'submissionId');
  if (!id) return null;
  const verdict = readString(value, 'verdict', 'status');
  return {
    id,
    itemId: readString(value, 'itemId', 'problemId', 'item_id', 'problem_id'),
    language: readString(value, 'language', 'lang'),
    verdict: VERDICT_FROM_WIRE[verdict] ?? verdict,
    passed: readNumber(value, 'passed', 'casesPassed', 'cases_passed', 'casePassed', 'case_passed'),
    total: readNumber(value, 'total', 'casesTotal', 'cases_total', 'caseTotal', 'case_total'),
    runtimeMs: readNumber(value, 'runtimeMs', 'runtime_ms', 'durationMs'),
    createdAt: readString(value, 'createdAt', 'created_at'),
  };
}

function parseSubmissionList(body: unknown): SubmissionRecord[] {
  const raw = Array.isArray(body)
    ? body
    : isRecord(body) && Array.isArray(body.submissions)
      ? body.submissions
      : isRecord(body) && Array.isArray(body.items)
        ? body.items
        : [];
  return raw
    .map(parseSubmissionRecord)
    .filter((record): record is SubmissionRecord => record !== null);
}

function parseSubmissionDetail(body: unknown): SubmissionDetail | null {
  const source = isRecord(body) && isRecord(body.submission) ? body.submission : body;
  const record = parseSubmissionRecord(source);
  if (!record || !isRecord(source)) return null;
  return { ...record, code: readString(source, 'code', 'source') };
}

/**
 * Largest source this client will put on the wire. An editor buffer has no size
 * limit, so without this a paste of a few MB becomes the request body — and the
 * truncated alternative would store a submission that no longer compiles, which
 * is worse than not storing it. Comfortably above any real solution.
 */
export const MAX_SUBMISSION_CODE_CHARS = 64_000;

/**
 * A uuid for one submission row. Older or non-secure browsers can use
 * getRandomValues; when neither browser API exists the server mints the id.
 */
export function newSubmissionId(): string {
  if (typeof crypto === 'undefined') return '';
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto.getRandomValues !== 'function') return '';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createSubmissionsApi(transport: SubmissionsTransport): SubmissionsApi {
  return {
    // Routes, envelope and field names are the Go handler's
    // (learning/submissions_api.go): every route sits behind /api/learning, the
    // write is wrapped in a `submission` object, and the problem is `problemId`.
    // A flat body under the wrong path is a 404 or a 400 the caller never sees,
    // because a submission is fire-and-forget history.
    async record(input) {
      if (!input.itemId.trim() || !input.code.trim()) return false;
      if (input.code.length > MAX_SUBMISSION_CODE_CHARS) return false;
      // The run may supply the same id held in local history. Otherwise mint one
      // here so retries can use one stable row identity; the server can mint an
      // id where browser crypto is unavailable.
      const id = input.id?.trim() || newSubmissionId();
      return transport.post('/api/learning/submissions', {
        submission: {
          ...(id ? { id } : {}),
          problemId: input.itemId,
          language: input.language,
          verdict: VERDICT_TO_WIRE[input.verdict] ?? input.verdict,
          casesPassed: input.passed,
          casesTotal: input.total,
          runtimeMs: input.runtimeMs,
          code: input.code,
          contentVersion: input.contentVersion,
        },
      });
    },
    async list(itemId, limit = 20, signal) {
      const id = itemId.trim();
      if (!id) return [];
      const query = new URLSearchParams({ problemId: id, limit: String(limit) });
      const body = await transport.get(`/api/learning/submissions?${query.toString()}`, signal);
      return body === null ? null : parseSubmissionList(body);
    },
    async detail(id, signal) {
      const submissionId = id.trim();
      if (!submissionId) return null;
      const body = await transport.get(
        `/api/learning/submissions/${encodeURIComponent(submissionId)}`,
        signal,
      );
      return body === null ? null : parseSubmissionDetail(body);
    },
  };
}
