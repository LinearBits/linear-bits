import { CODE_RUNNER_PAUSED_MESSAGE, isCodeRunnerEnabled } from '@/lib/run/codeRunnerGate';
import { platformFetchResult, type PlatformResult } from './platformClient';
import {
  invalidTrustedRunResponse,
  judgeErrorCode,
  readTrustedJudgeRejection,
  reportTrustedJudgeOutage,
  retryAfterMs,
  retryAfterSeconds,
  TRUSTED_JUDGE_TIMEOUT_MS,
  validOpaqueRunToken,
  type RunChallengeReleaseResponse,
  type RunChallengeResponse,
  type TrustedJudgeResponse,
  type TrustedJudgeResult,
  type VerifyTrustedRunResponse,
} from './trustedRunModels';

/** Mint a short-lived, profile-bound challenge for one problem/version/language. */
export async function createRunChallenge(
  input: {
    problemId: string;
    contentVersion: string;
    language: string;
    nonce?: string;
    expectedProfileId?: string;
    /** Binds the challenge to this exact source, so the judge cannot be replayed with other code. */
    sourceSha256?: string;
  },
  signal?: AbortSignal,
): Promise<PlatformResult<RunChallengeResponse>> {
  const problemId = input.problemId.trim();
  const contentVersion = input.contentVersion.trim();
  const language = input.language.trim().toLowerCase();
  if (!problemId || !contentVersion || !language) {
    return { ok: false, status: 400, error: 'problemId, contentVersion, and language required' };
  }
  if (contentVersion.length > 80 || language.length > 32) {
    return { ok: false, status: 400, error: 'invalid run challenge request' };
  }
  const response = await platformFetchResult<RunChallengeResponse>('/api/learning/run-challenges', {
    method: 'POST',
    body: JSON.stringify({
      problemId,
      contentVersion,
      language,
      nonce: input.nonce,
      expectedProfileId: input.expectedProfileId,
      ...(input.sourceSha256 && /^[a-f0-9]{64}$/.test(input.sourceSha256)
        ? { sourceSha256: input.sourceSha256 }
        : {}),
    }),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) return response;
  const body = response.data;
  if (
    !body ||
    !validOpaqueRunToken(body.challenge) ||
    typeof body.expiresAt !== 'string' ||
    !body.expiresAt.trim() ||
    typeof body.policyVersion !== 'string' ||
    !body.policyVersion.trim()
  ) {
    return invalidTrustedRunResponse('Run challenge service returned an invalid response.');
  }
  return response;
}

/**
 * Can this deployment's judge certify the problem at all? Asked before a
 * challenge is minted, because minting one is what charges the learner: a
 * judge without its hidden suite, or without certified support for the
 * problem, says so here and Submit stops before costing anything. Anything
 * short of that definite answer (an older judge, a network blip) is "unknown"
 * and the flow goes on as before.
 */
export async function trustedJudgeAvailability(
  problemId: string,
  signal?: AbortSignal,
): Promise<'available' | 'unavailable' | 'unknown'> {
  const id = problemId.trim();
  if (!id || !isCodeRunnerEnabled()) return 'unknown';
  try {
    const response = await fetch(`/__runner/judge/v1?problem_id=${encodeURIComponent(id)}`, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      ...(signal ? { signal } : {}),
    });
    if (response.ok) return 'available';
    if (response.status !== 503 && response.status !== 404) return 'unknown';
    const code = await judgeErrorCode(response);
    return code === 'judge-hidden-unavailable' ||
      code === 'judge-support-unavailable' ||
      code === 'problem-not-judgeable'
      ? 'unavailable'
      : 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Execute the challenge through the same-origin trusted judge. The opaque
 * challenge, result, and source never enter client state, telemetry, or errors.
 */
export async function judgeTrustedRun(
  input: { challenge: string; source: string },
  signal?: AbortSignal,
): Promise<TrustedJudgeResult> {
  if (!validOpaqueRunToken(input.challenge) || !input.source.trim()) {
    return { ok: false, status: 400, error: 'challenge and source required' };
  }
  // The judge executes the source server-side, so it obeys the same release
  // switch as every other run path.
  if (!isCodeRunnerEnabled()) return { ok: false, status: 503, error: CODE_RUNNER_PAUSED_MESSAGE };
  const timeoutController = new AbortController();
  const relayAbort = () => timeoutController.abort(signal?.reason);
  if (signal?.aborted) relayAbort();
  else signal?.addEventListener('abort', relayAbort, { once: true });
  const timer = globalThis.setTimeout(
    () => timeoutController.abort(new DOMException('Trusted judge timed out', 'TimeoutError')),
    TRUSTED_JUDGE_TIMEOUT_MS,
  );
  const send = (): Promise<Response> =>
    fetch('/__runner/judge/v1', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ challenge: input.challenge, source: input.source }),
      signal: timeoutController.signal,
    });
  try {
    let response = await send();
    // A saturated judge refuses a solve that is already correct, and the learner
    // gets no run_passed, no XP and no certification credit for it. Wait out the
    // window once rather than dropping a verified pass. Exactly one retry, and
    // only for capacity: a per-caller 429 means slow down, not try again.
    // Unknown 429s (an older judge without the split codes) still retry once.
    let code: string | undefined;
    if (response.status === 429 && !timeoutController.signal.aborted) {
      code = await judgeErrorCode(response);
      if (code !== 'rate-limited') {
        const wait = retryAfterMs(response);
        await new Promise<void>((resolve) => {
          const retryTimer = globalThis.setTimeout(resolve, wait);
          timeoutController.signal.addEventListener(
            'abort',
            () => {
              globalThis.clearTimeout(retryTimer);
              resolve();
            },
            { once: true },
          );
        });
        if (!timeoutController.signal.aborted) {
          response = await send();
          code = undefined;
        }
      }
    }
    if (!response.ok) {
      // No session signal on a 401: the judge reads no cookie, and its 401 means
      // the challenge token was invalid or expired. Publishing it re-verified
      // /me as a replaced session, aborting every in-flight read on the page.
      // A 422 is read only through readTrustedJudgeRejection's allowlist: the
      // verdict code and passed/total, never its message.
      if (code === undefined && response.status !== 422) {
        code = await judgeErrorCode(response);
      }
      const retryAfter = response.status === 429 ? retryAfterSeconds(response) : undefined;
      const rejection =
        response.status === 422 ? await readTrustedJudgeRejection(response) : undefined;
      // 5xx, or a 404 that means the judge route is not mounted. A 422 is a
      // verdict, and 401/403 is a lapsed session — neither is an outage.
      //
      // Capacity 429 is reported too. It used to be excluded, so the
      // instance-wide ceiling could refuse verified solves all day and produce
      // no telemetry at all. Per-caller rate limits are not an outage.
      if (
        response.status >= 500 ||
        response.status === 404 ||
        (response.status === 429 && code !== 'rate-limited')
      ) {
        reportTrustedJudgeOutage(`Trusted judge error (HTTP ${response.status})`, {
          status: response.status,
        });
      }
      return {
        ok: false,
        status: response.status,
        error:
          response.status === 422
            ? 'Trusted judge rejected the run.'
            : code === 'rate-limited'
              ? 'Too many trusted judge requests. Wait a moment and try again.'
              : response.status === 429
                ? 'Trusted judge is at capacity.'
                : 'Trusted judge is unavailable.',
        ...(rejection ? { rejection } : {}),
        ...(code ? { code } : {}),
        ...(retryAfter ? { retryAfterSeconds: retryAfter } : {}),
      };
    }
    let body: TrustedJudgeResponse | null = null;
    try {
      body = (await response.json()) as TrustedJudgeResponse;
    } catch {
      // Same message for both unusable-body branches so they share a fingerprint
      // and cost one report between them; `reason` says which one fired.
      reportTrustedJudgeOutage('Trusted judge returned an unusable response', {
        status: response.status,
        reason: 'non-json',
      });
      return invalidTrustedRunResponse('Trusted judge returned an invalid response.');
    }
    if (!body || !validOpaqueRunToken(body.result)) {
      reportTrustedJudgeOutage('Trusted judge returned an unusable response', {
        status: response.status,
        reason: 'missing-result',
      });
      return invalidTrustedRunResponse('Trusted judge returned an invalid response.');
    }
    return { ok: true, status: response.status, data: body };
  } catch {
    // Both aborts land here — the caller walking away and the timeout above —
    // and neither says anything about the judge's health.
    if (!timeoutController.signal.aborted) {
      reportTrustedJudgeOutage('Trusted judge unreachable', { status: 0 });
    }
    return { ok: false, status: 0, error: 'Trusted judge is unavailable.' };
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', relayAbort);
  }
}

/**
 * Hand back a challenge the judge refused without judging (see
 * releasableJudgeCode). The server revokes it and refunds its submit charge,
 * at most a few times a day; `reason: "daily-limit"` means the charge stands.
 */
export async function releaseRunChallenge(
  input: { nonce: string; code: string; retryAfterSeconds?: number },
  signal?: AbortSignal,
): Promise<PlatformResult<RunChallengeReleaseResponse>> {
  const response = await platformFetchResult<RunChallengeReleaseResponse>(
    '/api/learning/run-challenges/release',
    {
      method: 'POST',
      body: JSON.stringify({
        nonce: input.nonce,
        code: input.code,
        ...(input.retryAfterSeconds ? { retryAfterSeconds: input.retryAfterSeconds } : {}),
      }),
      ...(signal ? { signal } : {}),
    },
  );
  if (!response.ok) return response;
  const body = response.data;
  if (!body || typeof body.released !== 'boolean' || typeof body.refunded !== 'boolean') {
    return invalidTrustedRunResponse('Run challenge release returned an invalid response.');
  }
  return response;
}

/** Consume a trusted judge result exactly once under the authenticated profile. */
export async function verifyTrustedRunResult(
  input: { result: string },
  signal?: AbortSignal,
): Promise<PlatformResult<VerifyTrustedRunResponse>> {
  if (!validOpaqueRunToken(input.result)) {
    return { ok: false, status: 400, error: 'trusted run result required' };
  }
  const response = await platformFetchResult<VerifyTrustedRunResponse>(
    '/api/learning/verify-run-v2',
    {
      method: 'POST',
      body: JSON.stringify({ result: input.result }),
      ...(signal ? { signal } : {}),
    },
  );
  if (!response.ok) return response;
  const body = response.data;
  if (
    !body ||
    body.ok !== true ||
    typeof body.problemId !== 'string' ||
    typeof body.contentVersion !== 'string' ||
    typeof body.policyVersion !== 'string' ||
    typeof body.language !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(body.sourceSha256) ||
    typeof body.runPassed !== 'boolean' ||
    typeof body.replayed !== 'boolean' ||
    (body.assisted !== undefined && typeof body.assisted !== 'boolean')
  ) {
    return invalidTrustedRunResponse('Run verification service returned an invalid response.');
  }
  return response;
}
