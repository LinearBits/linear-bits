import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkPatternQuestAnswer, pullContentCheckpointResult } from './contentApi';
import { resetPlatformConfiguredCache, setPlatformFetchAudience } from './platformClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const answer = { questionId: 'q1', choiceId: '9f2c11aa00b1c3d4', expectedContentVersion: '2+ids2' };
const verdict = {
  correct: false,
  correctChoiceId: '01ab77cd45ef9900',
  explain: 'Why the other one is right.',
  contentVersion: '2+ids2',
};

describe('checkPatternQuestAnswer', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts one committed answer and returns the server verdict', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse(verdict),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await checkPatternQuestAnswer('graphs-pattern-quest', answer);

    expect(result).toEqual({ ok: true, status: 200, data: verdict });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/api/content/checkpoints/graphs-pattern-quest/answer');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual(answer);
  });

  it.each([
    ['no correct flag', { ...verdict, correct: undefined }],
    ['no key', { ...verdict, correctChoiceId: '' }],
    ['no explanation field', { ...verdict, explain: undefined }],
    ['no version', { ...verdict, contentVersion: undefined }],
    ['an empty body', null],
  ])('reports a 200 with %s as a failed check, not a verdict', async (_name, body) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(body)),
    );

    const result = await checkPatternQuestAnswer('graphs-pattern-quest', answer);

    expect(result.ok).toBe(false);
  });

  it.each([409, 401, 402, 404, 429, 503])(
    'surfaces HTTP %s with its status and never retries the POST',
    async (status) => {
      const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
        jsonResponse({ error: 'refused' }, status),
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await checkPatternQuestAnswer('graphs-pattern-quest', answer);

      expect(result).toMatchObject({ ok: false, status });
      // A 5xx also triggers the client's own health probe; only the answer
      // POST itself must not be replayed.
      const posts = fetchMock.mock.calls.filter(([url]) => String(url).includes('/answer'));
      expect(posts).toHaveLength(1);
    },
  );

  it('aborts with the caller signal', async () => {
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    const pending = checkPatternQuestAnswer('graphs-pattern-quest', answer, {
      signal: controller.signal,
    });
    controller.abort();

    expect((await pending).ok).toBe(false);
  });

  it('works with a caller signal where AbortSignal.any is missing (Safari < 17.4)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(verdict)),
    );
    const any = AbortSignal.any;
    Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true });
    try {
      const signal = new AbortController().signal;
      const answered = await checkPatternQuestAnswer('graphs-pattern-quest', answer, { signal });
      expect(answered).toEqual({ ok: true, status: 200, data: verdict });
      const checkpoint = await pullContentCheckpointResult('graphs-pattern-quest', { signal });
      expect(checkpoint.ok).toBe(true);
    } finally {
      Object.defineProperty(AbortSignal, 'any', { value: any, configurable: true });
    }
  });
});
