import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { PlatformResult } from './platformClient';

// Models and response checks for the trusted-run flow: run challenges, the
// same-origin judge, and verification of its result.

export interface RunChallengeResponse {
  challenge: string;
  expiresAt: string;
  policyVersion: string;
  quota?: {
    unlimited: boolean;
    limit?: number;
    remaining?: number;
    resets_at?: string;
    period?: string;
  };
}

export interface TrustedJudgeResponse {
  result: string;
}

/** The judge's verdict codes for a submission that ran and did not pass. */
const TRUSTED_JUDGE_REJECTION_CODES = [
  'wrong-answer',
  'runtime-error',
  'run-timeout',
  'compile-error',
  'harness-error',
  'suite-output-invalid',
] as const;
type TrustedJudgeRejectionCode = (typeof TRUSTED_JUDGE_REJECTION_CODES)[number];

/** What a 422 may tell the learner: a known code and the suite counts, nothing else. */
export interface TrustedJudgeRejection {
  code: TrustedJudgeRejectionCode;
  passed: number;
  total: number;
}

export type TrustedJudgeResult = PlatformResult<TrustedJudgeResponse> & {
  rejection?: TrustedJudgeRejection;
  /** The judge's error code for a refusal (`runner-*`, `judge-busy`, ...). */
  code?: string;
  /** A 429's Retry-After, in whole seconds. */
  retryAfterSeconds?: number;
};

/**
 * A judge refusal that never judged the source (a sandbox fault, no hidden
 * suite or certified support, a full queue, an uncertified content version).
 * The server releases the challenge and refunds its submit charge.
 */
export function releasableJudgeCode(code: string | undefined): code is string {
  return (
    code === 'judge-hidden-unavailable' ||
    code === 'judge-support-unavailable' ||
    code === 'judge-busy' ||
    code === 'content-version-uncertified' ||
    (code !== undefined && /^runner-[a-z0-9-]{1,48}$/.test(code))
  );
}

/** POST /api/learning/run-challenges/release. */
export interface RunChallengeReleaseResponse {
  released: boolean;
  refunded: boolean;
  /** Why nothing was released: the day's refunds are spent, so the charge stands. */
  reason?: 'daily-limit';
  retryAfterSeconds?: number;
  quota?: RunChallengeResponse['quota'];
}

/**
 * Read a 422 body through an allowlist. Its message is never read: only the
 * verdict code and two integers, so nothing derived from learner source or the
 * hidden suite can reach client state or telemetry.
 */
export async function readTrustedJudgeRejection(
  response: Response,
): Promise<TrustedJudgeRejection | undefined> {
  try {
    const body = (await response.json()) as {
      code?: unknown;
      error?: { code?: unknown } | string;
      passed?: unknown;
      total?: unknown;
    } | null;
    const code =
      typeof body?.code === 'string'
        ? body.code
        : body?.error && typeof body.error === 'object'
          ? body.error.code
          : undefined;
    const passed = body?.passed;
    const total = body?.total;
    if (
      typeof code !== 'string' ||
      !(TRUSTED_JUDGE_REJECTION_CODES as readonly string[]).includes(code) ||
      typeof passed !== 'number' ||
      typeof total !== 'number' ||
      !Number.isInteger(passed) ||
      !Number.isInteger(total) ||
      passed < 0 ||
      total <= 0 ||
      passed > total ||
      total > 10_000
    ) {
      return undefined;
    }
    return { code: code as TrustedJudgeRejectionCode, passed, total };
  } catch {
    return undefined;
  }
}

export function trustedJudgeRejectionMessage(rejection: TrustedJudgeRejection | undefined): string {
  const unchanged = 'My Learning was not updated.';
  if (!rejection) return `The hosted judge did not verify this submission. ${unchanged}`;
  const { code, passed, total } = rejection;
  const counts = `${passed}/${total} judge tests passed`;
  switch (code) {
    case 'wrong-answer':
      return `Wrong answer: ${counts}, including hidden tests. ${unchanged} (${code})`;
    case 'runtime-error':
      return `Runtime error on a judge test: ${counts}. ${unchanged} (${code})`;
    case 'run-timeout':
      return `Time limit exceeded on the ${total} judge tests, which include larger hidden inputs. ${unchanged} (${code})`;
    case 'compile-error':
      return `The judge could not compile this submission. ${unchanged} (${code})`;
    default:
      return `The judge could not run this submission's entry point. ${unchanged} (${code})`;
  }
}

export interface VerifyTrustedRunResponse {
  ok: boolean;
  problemId: string;
  contentVersion: string;
  policyVersion: string;
  language: string;
  sourceSha256: string;
  runPassed: boolean;
  replayed: boolean;
  /** The learner saw the reference first: the pass completes the item but earns no certification credit. */
  assisted?: boolean;
}

const MAX_OPAQUE_RUN_TOKEN_LENGTH = 128 * 1024;
export const TRUSTED_JUDGE_TIMEOUT_MS = 45_000;
const TRUSTED_JUDGE_MAX_RETRY_WAIT_MS = 6_000;
const TRUSTED_JUDGE_RETRY_FALLBACK_MS = 1_500;

export function validOpaqueRunToken(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= MAX_OPAQUE_RUN_TOKEN_LENGTH
  );
}

export function invalidTrustedRunResponse(error: string): PlatformResult<never> {
  return { ok: false, status: 502, error };
}

export function reportTrustedJudgeOutage(
  message: string,
  extra: Record<string, string | number>,
): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  reportCrash(new Error(message), { where: 'trusted-judge', extra });
}

export function retryAfterMs(response: Response): number {
  const header = response.headers.get('Retry-After');
  const seconds = header ? Number(header.trim()) : NaN;
  if (!Number.isFinite(seconds) || seconds < 0) return TRUSTED_JUDGE_RETRY_FALLBACK_MS;
  return Math.min(Math.round(seconds * 1000), TRUSTED_JUDGE_MAX_RETRY_WAIT_MS);
}

/** A Retry-After header in whole seconds, uncapped (the release endpoint caps it). */
export function retryAfterSeconds(response: Response): number | undefined {
  const seconds = Number(response.headers.get('Retry-After')?.trim() ?? NaN);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

export async function judgeErrorCode(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as {
      code?: unknown;
      error?: { code?: unknown } | string;
    };
    const code =
      typeof body?.code === 'string'
        ? body.code
        : body?.error && typeof body.error === 'object'
          ? body.error.code
          : undefined;
    return typeof code === 'string' ? code : undefined;
  } catch {
    return undefined;
  }
}
