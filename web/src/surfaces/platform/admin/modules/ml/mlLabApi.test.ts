import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ platformFetchStatus: vi.fn() }));

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: mocks.platformFetchStatus,
}));

import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  anomalyResult,
  fetchFeedbackDuplicates,
  fetchFeedbackTriage,
  fetchMlAnomalies,
  predictMl,
  quietPredict,
  resetFeedbackMlCache,
  resetMlLabCache,
} from './mlLabApi';
import { ML_MODULES } from './mlModules';

function ok(data: unknown) {
  return { ok: true as const, status: 200, data };
}

let runtime = createTestRuntime();

afterEach(() => {
  vi.clearAllMocks();
  resetMlLabCache(runtime);
  resetFeedbackMlCache(runtime);
  runtime = createTestRuntime();
});

describe('ML Lab staff fetchers', () => {
  it('passes an unavailable envelope through with its reason', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce(
      ok({ available: false, reason: 'pad ML not configured' }),
    );
    await expect(predictMl('sentiment', {})).resolves.toEqual(
      ok({ available: false, reason: 'pad ML not configured' }),
    );
  });

  it('keeps an HTTP failure as a failed result', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce({ ok: false, status: 403, error: 'forbidden' });
    await expect(predictMl('sentiment', {})).resolves.toEqual({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
  });

  it('posts a predict payload to the module route and unwraps `result`', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce(
      ok({ available: true, module: 'stuck', result: { p_stuck: 0.8 } }),
    );
    const res = await predictMl('stuck', { runs: 3 });
    expect(res).toEqual(ok({ available: true, result: { p_stuck: 0.8 } }));
    const [path, init] = mocks.platformFetchStatus.mock.calls[0]!;
    expect(path).toBe('/api/learning/ml/staff/predict/stuck');
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ runs: 3 }) });
  });

  it('accepts a gateway that answers the pad JSON beside `available`', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce(
      ok({ available: true, module: 'spellfix', corrected: 'binary search', changed: true }),
    );
    await expect(predictMl('spellfix', { query: 'binery serch' })).resolves.toEqual(
      ok({ available: true, result: { corrected: 'binary search', changed: true } }),
    );
  });

  it('reads anomaly metrics and drops a metric with no points', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce(
      ok({
        available: true,
        metrics: [
          {
            metric: 'signups',
            result: {
              points: [
                {
                  date: '2026-10-01',
                  value: 10,
                  expected: 9,
                  lower: 6,
                  upper: 12,
                  z: 0.4,
                  is_anomaly: false,
                },
                {
                  date: '2026-10-02',
                  value: 40,
                  expected: 9,
                  lower: 6,
                  upper: 12,
                  z: 6.1,
                  is_anomaly: true,
                },
              ],
              anomalies: [
                { date: '2026-10-02', value: 40, expected: 9, z: 6.1, direction: 'spike' },
              ],
              level_shift: null,
              trend: 'up',
            },
          },
          { metric: 'feedback', result: { points: null } },
        ],
        unavailable: [{ metric: 'client_errors', reason: 'model timed out' }, { reason: 'x' }],
      }),
    );
    const res = await fetchMlAnomalies(5);
    expect(mocks.platformFetchStatus).toHaveBeenCalledWith(
      '/api/learning/ml/staff/anomalies?days=14',
    );
    expect(res.ok && res.data.available && res.data.metrics.map((m) => m.metric)).toEqual([
      'signups',
    ]);
    expect(res.ok && res.data.available && res.data.unavailable).toEqual([
      { metric: 'client_errors', reason: 'model timed out' },
    ]);
  });
});

describe('ML Lab helpers', () => {
  it('parses an anomaly answer defensively', () => {
    expect(anomalyResult(null)).toBeNull();
    expect(anomalyResult({ points: [] })).toBeNull();
    expect(
      anomalyResult({
        points: [{ date: '2026-10-01', value: 'x' }],
        level_shift: { date: '2026-10-01', delta: 3 },
        trend: 'sideways',
      }),
    ).toEqual({
      points: [
        { date: '2026-10-01', value: 0, expected: 0, lower: 0, upper: 0, z: 0, is_anomaly: false },
      ],
      anomalies: [],
      level_shift: { date: '2026-10-01', delta: 3 },
      trend: 'flat',
    });
  });

  it('ships a JSON-serialisable sample payload for each of the 4 lab models', () => {
    expect(ML_MODULES.map((spec) => spec.id)).toEqual([
      'study_time',
      'plan_pacing',
      'neardup',
      'anomaly',
    ]);
    for (const spec of ML_MODULES) {
      const sample = spec.sample();
      expect(JSON.parse(JSON.stringify(sample)), spec.id).toEqual(sample);
      expect(Object.keys(sample).length, spec.id).toBeGreaterThan(0);
    }
    const anomaly = ML_MODULES.find((spec) => spec.id === 'anomaly')!.sample();
    expect((anomaly.series as unknown[]).length).toBeGreaterThanOrEqual(14);
  });

  it('gives the neardup sample a real near-duplicate pair above its threshold', () => {
    // Mirrors neardup/minhash.py: NFKC + casefold, [^\W_]+ tokens, word 3-shingles.
    const shingles = (text: string) => {
      const toks =
        text
          .normalize('NFKC')
          .toLowerCase()
          .match(/[\p{L}\p{N}]+/gu) ?? [];
      return new Set(toks.slice(0, -2).map((_, i) => toks.slice(i, i + 3).join(' ')));
    };
    const jaccard = (a: string, b: string) => {
      const [sa, sb] = [shingles(a), shingles(b)];
      const shared = [...sa].filter((s) => sb.has(s)).length;
      return shared / (sa.size + sb.size - shared);
    };
    const sample = ML_MODULES.find((spec) => spec.id === 'neardup')!.sample();
    const [a, b, other] = sample.texts as string[];
    const threshold = sample.threshold as number;
    expect(jaccard(a!, b!)).toBeGreaterThanOrEqual(0.6);
    expect(jaccard(a!, b!)).toBeGreaterThan(threshold);
    expect(jaccard(a!, other!)).toBeLessThan(threshold);
    expect(jaccard(b!, other!)).toBeLessThan(threshold);
  });
});

describe('integration reads', () => {
  it('caches a prediction per payload', async () => {
    mocks.platformFetchStatus.mockResolvedValue(ok({ available: true, result: { label: 'x' } }));
    await expect(quietPredict(runtime, 'sentiment', { text: 'a' })).resolves.toEqual({
      label: 'x',
    });
    await expect(quietPredict(runtime, 'sentiment', { text: 'a' })).resolves.toEqual({
      label: 'x',
    });
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(1);
  });

  it('goes quiet after an unavailable answer instead of retrying per call', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce({ ok: false, status: 403, error: 'forbidden' });
    await expect(quietPredict(runtime, 'sentiment', { text: 'a' })).resolves.toBeNull();
    await expect(quietPredict(runtime, 'feedback_triage', { text: 'b' })).resolves.toBeNull();
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(1);
  });

  it('quiets only the module whose model answered unavailable', async () => {
    mocks.platformFetchStatus.mockImplementation(async (path: string) =>
      path.endsWith('/item_analysis')
        ? ok({ available: false, reason: 'model not trained yet' })
        : ok({ available: true, result: { label: 'x' } }),
    );
    await expect(
      quietPredict(runtime, 'item_analysis', { question_ids: ['a'] }),
    ).resolves.toBeNull();
    await expect(
      quietPredict(runtime, 'item_analysis', { question_ids: ['b'] }),
    ).resolves.toBeNull();
    await expect(quietPredict(runtime, 'sentiment', { text: 'a' })).resolves.toEqual({
      label: 'x',
    });
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(2);
  });
});

describe('feedback inbox suggestions', () => {
  const triageRows = {
    'fb-1': {
      category: 'billing',
      confidence: 0.9,
      priority: 'p1',
      top: [
        { category: 'billing', p: 0.9 },
        { category: '', p: 0.05 },
      ],
      keywords: ['charged', 7],
      sentiment: { label: 'negative', score: -0.6 },
    },
    'fb-2': { sentiment: { label: 'neutral', score: 0 } },
    'fb-3': { category: '' },
  };

  it('reads a page in one request and joins a request already in flight', async () => {
    mocks.platformFetchStatus.mockResolvedValue(ok({ available: true, rows: triageRows }));
    const page = [
      { id: 'fb-1', updatedAt: 't1' },
      { id: 'fb-2', updatedAt: 't1' },
      { id: 'fb-3', updatedAt: 't1' },
    ];
    const [all, one] = await Promise.all([
      fetchFeedbackTriage(page, runtime),
      fetchFeedbackTriage([{ id: 'fb-1', updatedAt: 't1' }], runtime),
    ]);
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(1);
    expect(mocks.platformFetchStatus).toHaveBeenCalledWith('/api/admin/feedback/ml/triage', {
      method: 'POST',
      body: JSON.stringify({ ids: ['fb-1', 'fb-2', 'fb-3'] }),
    });
    expect(all.get('fb-1')).toEqual({
      category: 'billing',
      confidence: 0.9,
      priority: 'p1',
      keywords: ['charged'],
      top: [{ category: 'billing', p: 0.9 }],
      sentiment: { label: 'negative', score: -0.6 },
    });
    expect(all.get('fb-2')?.category).toBe('');
    expect(all.has('fb-3')).toBe(false);
    expect(one.get('fb-1')?.priority).toBe('p1');

    // A new version of one report asks for that report only.
    await fetchFeedbackTriage([...page.slice(1), { id: 'fb-1', updatedAt: 't2' }], runtime);
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(2);
    expect(mocks.platformFetchStatus.mock.calls[1]![1].body).toBe(
      JSON.stringify({ ids: ['fb-1'] }),
    );
  });

  it('backs off after an unavailable answer and asks again later', async () => {
    mocks.platformFetchStatus.mockResolvedValueOnce(ok({ available: false, reason: 'off' }));
    await expect(fetchFeedbackTriage([{ id: 'fb-1' }], runtime)).resolves.toEqual(new Map());
    await expect(fetchFeedbackTriage([{ id: 'fb-2' }], runtime)).resolves.toEqual(new Map());
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(1);

    resetFeedbackMlCache(runtime);
    mocks.platformFetchStatus.mockResolvedValueOnce({ ok: false, status: 403, error: 'forbidden' });
    await expect(fetchFeedbackTriage([{ id: 'fb-1' }], runtime)).resolves.toEqual(new Map());
    await fetchFeedbackTriage([{ id: 'fb-1' }], runtime);
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(2);
  });

  it('reads possible duplicates, caches them per report version, and drops junk', async () => {
    mocks.platformFetchStatus.mockResolvedValue(
      ok({
        available: true,
        matches: [
          {
            id: 'fb-0',
            reference: 'FB-ORIG',
            subject: 'Charged twice',
            status: 'triaged',
            createdAt: '2026-10-01T09:00:00Z',
            similarity: 0.82,
          },
          { id: '', reference: 'FB-NOID', similarity: 0.9 },
          { id: 'fb-9', reference: 'FB-ZERO', similarity: 0 },
        ],
      }),
    );
    const report = { id: 'fb 1', updatedAt: 't1' };
    await expect(fetchFeedbackDuplicates(report, runtime)).resolves.toEqual([
      {
        id: 'fb-0',
        reference: 'FB-ORIG',
        subject: 'Charged twice',
        status: 'triaged',
        createdAt: '2026-10-01T09:00:00Z',
        similarity: 0.82,
      },
    ]);
    await fetchFeedbackDuplicates(report, runtime);
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(1);
    expect(mocks.platformFetchStatus).toHaveBeenCalledWith(
      '/api/admin/feedback/fb%201/possible-duplicates',
    );
  });

  it('answers null for duplicates when the model is unavailable, then stays quiet', async () => {
    mocks.platformFetchStatus.mockResolvedValue(ok({ available: false, reason: 'off' }));
    await expect(fetchFeedbackDuplicates({ id: 'fb-1' }, runtime)).resolves.toBeNull();
    await expect(fetchFeedbackDuplicates({ id: 'fb-2' }, runtime)).resolves.toBeNull();
    expect(mocks.platformFetchStatus).toHaveBeenCalledTimes(1);
  });
});
