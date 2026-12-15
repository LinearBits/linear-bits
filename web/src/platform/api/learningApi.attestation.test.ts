import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@/lib/session/sessionSignal';
import {
  createRunChallenge,
  judgeTrustedRun,
  releaseRunChallenge,
  trustedJudgeAvailability,
  trustedJudgeRejectionMessage,
  verifyTrustedRunResult,
} from './learningApi';
import { releasableJudgeCode } from './trustedRunModels';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  platformFetchResult: (...args: unknown[]) => platformFetchResult(...args),
}));

describe('trusted run v2 API contract', () => {
  beforeEach(() => platformFetchResult.mockReset());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetSessionSignalForTests();
  });

  it('does not report a rejected challenge (judge 401) as a lost session', async () => {
    const onUnauthorized = vi.fn();
    subscribeSessionUnauthorized(onUnauthorized);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 401, json: vi.fn(async () => ({})) })),
    );

    const response = await judgeTrustedRun({ challenge: 'opaque-challenge', source: 'x' });

    expect(response).toMatchObject({ ok: false, status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('mints a profile-bound challenge for the exact problem, version, and language', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        challenge: 'opaque-challenge',
        expiresAt: '2026-08-11T12:00:00Z',
        policyVersion: 'v2',
      },
    });

    await createRunChallenge({
      problemId: ' two-sum ',
      contentVersion: ' content-v3 ',
      language: ' Go ',
    });

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/run-challenges', {
      method: 'POST',
      body: JSON.stringify({
        problemId: 'two-sum',
        contentVersion: 'content-v3',
        language: 'go',
      }),
    });
  });

  it('binds the challenge to the exact source hash when one is given', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        challenge: 'opaque-challenge',
        expiresAt: '2026-08-11T12:00:00Z',
        policyVersion: 'v2',
      },
    });
    await createRunChallenge({
      problemId: 'two-sum',
      contentVersion: '1.0.0',
      language: 'go',
      sourceSha256: 'b'.repeat(64),
    });
    expect(platformFetchResult).toHaveBeenLastCalledWith('/api/learning/run-challenges', {
      method: 'POST',
      body: JSON.stringify({
        problemId: 'two-sum',
        contentVersion: '1.0.0',
        language: 'go',
        sourceSha256: 'b'.repeat(64),
      }),
    });
  });

  it('posts source and the opaque challenge only to the same-origin judge', async () => {
    const json = vi.fn(async () => ({ result: 'opaque-result' }));
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        ({ ok: true, status: 200, json }) as unknown as Response,
    );
    vi.stubGlobal('fetch', fetchMock);
    const source = 'func twoSum() {}';

    await expect(judgeTrustedRun({ challenge: 'opaque-challenge', source })).resolves.toEqual({
      ok: true,
      status: 200,
      data: { result: 'opaque-result' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe('/__runner/judge/v1');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' });
    expect(JSON.parse(String(init?.body))).toEqual({ challenge: 'opaque-challenge', source });
  });

  it('turns a structured 422 into a source-free rejection with only code and counts', async () => {
    const json = vi.fn(async () => ({
      error: { code: 'wrong-answer', message: 'do not echo private learner source' },
      passed: 3,
      total: 7,
      detail: 'private learner source',
    }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 422, json })),
    );

    const response = await judgeTrustedRun({
      challenge: 'opaque-challenge',
      source: 'private learner source',
    });

    expect(response).toEqual({
      ok: false,
      status: 422,
      error: 'Trusted judge rejected the run.',
      rejection: { code: 'wrong-answer', passed: 3, total: 7 },
    });
    expect(JSON.stringify(response)).not.toContain('private learner source');
    expect(
      trustedJudgeRejectionMessage('rejection' in response ? response.rejection : undefined),
    ).toMatch(/3\/7 judge tests passed.*wrong-answer/);
  });

  it('drops a 422 verdict it does not recognise rather than echoing it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 422,
        json: async () => ({ error: { code: '<script>' }, passed: 9, total: 2 }),
      })),
    );
    const response = await judgeTrustedRun({ challenge: 'opaque-challenge', source: 's' });
    expect(response).toEqual({ ok: false, status: 422, error: 'Trusted judge rejected the run.' });
  });

  it('asks the judge whether it can certify a problem before a challenge is charged', async () => {
    const respond = (status: number, body: unknown) =>
      vi.fn(async () => ({ ok: status === 200, status, json: async () => body }));
    vi.stubGlobal('fetch', respond(200, { problem_id: 'two-sum' }));
    expect(await trustedJudgeAvailability('two-sum')).toBe('available');
    vi.stubGlobal('fetch', respond(503, { error: { code: 'judge-hidden-unavailable' } }));
    expect(await trustedJudgeAvailability('two-sum')).toBe('unavailable');
    vi.stubGlobal('fetch', respond(404, { error: { code: 'problem-not-judgeable' } }));
    expect(await trustedJudgeAvailability('two-sum')).toBe('unavailable');
    vi.stubGlobal('fetch', respond(404, 'not mounted'));
    expect(await trustedJudgeAvailability('two-sum')).toBe('unknown');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    expect(await trustedJudgeAvailability('two-sum')).toBe('unknown');
  });

  it('relays only the opaque result to the consuming API', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        problemId: 'two-sum',
        contentVersion: 'v3',
        policyVersion: 'v2',
        language: 'go',
        sourceSha256: 'a'.repeat(64),
        runPassed: true,
        replayed: false,
      },
    });

    await verifyTrustedRunResult({ result: 'opaque-result' });

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/verify-run-v2', {
      method: 'POST',
      body: JSON.stringify({ result: 'opaque-result' }),
    });
  });

  it('fails closed on malformed opaque tokens and malformed verification responses', async () => {
    await expect(
      createRunChallenge({ problemId: '', contentVersion: 'v1', language: 'go' }),
    ).resolves.toMatchObject({ ok: false, status: 400 });
    await expect(judgeTrustedRun({ challenge: '', source: 'code' })).resolves.toMatchObject({
      ok: false,
      status: 400,
    });
    await expect(verifyTrustedRunResult({ result: '' })).resolves.toMatchObject({
      ok: false,
      status: 400,
    });
    expect(platformFetchResult).not.toHaveBeenCalled();

    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, sourceSha256: 'not-a-hash' },
    });
    await expect(verifyTrustedRunResult({ result: 'opaque-result' })).resolves.toMatchObject({
      ok: false,
      status: 502,
    });
  });
});

describe('releasing a challenge the judge refused unjudged', () => {
  beforeEach(() => platformFetchResult.mockReset());

  it('releases only refusals that never judged the source', () => {
    for (const code of [
      'judge-busy',
      'judge-hidden-unavailable',
      'judge-support-unavailable',
      'content-version-uncertified',
      'runner-oom',
    ]) {
      expect(releasableJudgeCode(code), code).toBe(true);
    }
    for (const code of [
      undefined,
      'rate-limited',
      'wrong-answer',
      'runner-',
      'judge-at-capacity',
    ]) {
      expect(releasableJudgeCode(code), String(code)).toBe(false);
    }
  });

  it('posts the nonce, the judge code and its wait, and checks the answer', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { released: true, refunded: true, retryAfterSeconds: 30 },
    });

    const released = await releaseRunChallenge({
      nonce: 'a'.repeat(32),
      code: 'judge-busy',
      retryAfterSeconds: 30,
    });

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/run-challenges/release', {
      method: 'POST',
      body: JSON.stringify({ nonce: 'a'.repeat(32), code: 'judge-busy', retryAfterSeconds: 30 }),
    });
    expect(released).toMatchObject({ ok: true, data: { released: true, refunded: true } });

    platformFetchResult.mockResolvedValueOnce({ ok: true, status: 200, data: { released: 'yes' } });
    await expect(
      releaseRunChallenge({ nonce: 'a'.repeat(32), code: 'runner-oom' }),
    ).resolves.toMatchObject({ ok: false, status: 502 });
  });

  it('fails closed on a verification answer whose assisted flag is not a boolean', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        ok: true,
        problemId: 'two-sum',
        contentVersion: 'v1',
        policyVersion: 'v2',
        language: 'go',
        sourceSha256: 'a'.repeat(64),
        runPassed: true,
        replayed: false,
        assisted: 'yes',
      },
    });

    await expect(verifyTrustedRunResult({ result: 'opaque-result' })).resolves.toMatchObject({
      ok: false,
      status: 502,
    });
  });
});

describe('trusted judge capacity (429)', () => {
  // The judge had a 60/minute ceiling for the entire product. A hundred learners
  // solving in the same minute meant forty correct solutions were refused — no
  // run_passed, so no XP, no badge progress, no certification credit — and 429
  // was excluded from outage reporting, so nobody ever saw it happen.
  function fetchReturning(
    ...responses: Array<{ status: number; retryAfter?: string; errorCode?: string }>
  ) {
    const calls: Array<RequestInit | undefined> = [];
    let index = 0;
    return {
      calls,
      mock: vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        calls.push(init);
        const next = responses[Math.min(index, responses.length - 1)]!;
        index += 1;
        return {
          ok: next.status < 400,
          status: next.status,
          headers: {
            get: (name: string) => (name === 'Retry-After' ? (next.retryAfter ?? null) : null),
          },
          json: async () =>
            next.status === 200
              ? { result: 'opaque-result' }
              : {
                  error: {
                    code: next.errorCode ?? 'judge-at-capacity',
                    message: 'retry',
                    retryable: true,
                  },
                },
        } as unknown as Response;
      }),
    };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('waits out the capacity window and retries once', async () => {
    const { mock } = fetchReturning({ status: 429, retryAfter: '0' }, { status: 200 });
    vi.stubGlobal('fetch', mock);

    const result = await judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' });

    expect(mock).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(true);
  });

  it('gives up after one retry rather than storming a saturated judge', async () => {
    const { mock } = fetchReturning({ status: 429, retryAfter: '0' });
    vi.stubGlobal('fetch', mock);

    const result = await judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' });

    expect(mock).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.status).toBe(429);
  });

  it('reports capacity as a distinct message rather than a generic outage', async () => {
    const { mock } = fetchReturning({ status: 429, retryAfter: '0' });
    vi.stubGlobal('fetch', mock);

    const result = await judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' });

    expect(result.ok === false && result.error).toBe('Trusted judge is at capacity.');
  });

  it('caps an absurd Retry-After so a learner is not left hanging', async () => {
    const { mock } = fetchReturning({ status: 429, retryAfter: '86400' }, { status: 200 });
    vi.stubGlobal('fetch', mock);

    const started = Date.now();
    const result = await judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' });

    expect(Date.now() - started).toBeLessThan(10_000);
    expect(result.ok).toBe(true);
  });

  it('carries the refusal code and the last Retry-After for the release call', async () => {
    const busy = fetchReturning(
      { status: 429, retryAfter: '0', errorCode: 'judge-busy' },
      { status: 429, retryAfter: '30', errorCode: 'judge-busy' },
    );
    vi.stubGlobal('fetch', busy.mock);
    await expect(
      judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' }),
    ).resolves.toMatchObject({ ok: false, status: 429, code: 'judge-busy', retryAfterSeconds: 30 });

    const faulted = fetchReturning({ status: 503, errorCode: 'runner-oom' });
    vi.stubGlobal('fetch', faulted.mock);
    await expect(
      judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' }),
    ).resolves.toMatchObject({ ok: false, status: 503, code: 'runner-oom' });
  });

  it('does not retry a per-caller rate limit or call it capacity', async () => {
    const { mock } = fetchReturning({ status: 429, retryAfter: '0', errorCode: 'rate-limited' });
    vi.stubGlobal('fetch', mock);

    const result = await judgeTrustedRun({ challenge: 'a'.repeat(24), source: 'print(1)' });

    expect(mock).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.error).toBe(
      'Too many trusted judge requests. Wait a moment and try again.',
    );
  });
});
