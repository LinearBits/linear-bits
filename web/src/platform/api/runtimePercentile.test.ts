import { describe, expect, it, vi } from 'vitest';
import { createRuntimePercentileApi, parseRuntimePercentile } from './runtimePercentile';

describe('parseRuntimePercentile', () => {
  it('reads a ranked answer whatever the server calls the fields', () => {
    expect(parseRuntimePercentile({ percentile: 82, sampleSize: 140 })).toEqual({
      status: 'ranked',
      percentile: 82,
      sampleSize: 140,
    });
    expect(parseRuntimePercentile({ runtime_percentile: '61.4', sample_size: 12 })).toEqual({
      status: 'ranked',
      percentile: 61,
      sampleSize: 12,
    });
    // A 0–1 fraction is the other common wire convention.
    expect(parseRuntimePercentile({ percentile: 0.75, n: 9 })).toEqual({
      status: 'ranked',
      percentile: 75,
      sampleSize: 9,
    });
  });

  it('unwraps a percentile nested under its own key', () => {
    expect(parseRuntimePercentile({ percentile: { percentile: 40, count: 8 } })).toEqual({
      status: 'ranked',
      percentile: 40,
      sampleSize: 8,
    });
  });

  it('reads the body the Go handler actually sends', () => {
    // learning/problem_stats_api.go RuntimePercentileDTO, ranked.
    expect(
      parseRuntimePercentile({
        problemId: 'two-sum',
        language: 'go',
        runtimeMs: 120,
        samples: 240,
        minSample: 20,
        beatsPct: 71,
        resolutionPct: 1,
      }),
    ).toEqual({ status: 'ranked', percentile: 71, sampleSize: 240 });

    // The same DTO with the percentile withheld: the refusal is in `reason`.
    expect(
      parseRuntimePercentile({
        problemId: 'two-sum',
        language: 'go',
        samples: 4,
        minSample: 20,
        resolutionPct: 100,
        reason: 'sample_too_small',
      }),
    ).toEqual({ status: 'insufficient-sample', sampleSize: 4, required: 20 });

    expect(parseRuntimePercentile({ samples: 0, minSample: 20, reason: 'no_stats' })).toEqual({
      status: 'insufficient-sample',
      sampleSize: 0,
      required: 20,
    });
  });

  it('does not blame the sample size for a refusal that is about the run', () => {
    // "Not enough submissions yet" would be a false explanation for these two —
    // nothing was ranked because this run is not rankable, so nothing is shown.
    expect(
      parseRuntimePercentile({ samples: 900, minSample: 20, reason: 'not_accepted' }),
    ).toBeNull();
    expect(
      parseRuntimePercentile({ samples: 900, minSample: 20, reason: 'no_runtime' }),
    ).toBeNull();
  });

  it('keeps "too few submissions" distinct from a ranking', () => {
    expect(parseRuntimePercentile({ status: 'insufficient_sample', sampleSize: 3 })).toEqual({
      status: 'insufficient-sample',
      sampleSize: 3,
      required: 0,
    });
    expect(parseRuntimePercentile({ ranked: false, count: 2, threshold: 10 })).toEqual({
      status: 'insufficient-sample',
      sampleSize: 2,
      required: 10,
    });
  });

  it('never invents a percentile from a body that has none', () => {
    expect(parseRuntimePercentile({ sampleSize: 4 })).toEqual({
      status: 'insufficient-sample',
      sampleSize: 4,
      required: 0,
    });
    expect(parseRuntimePercentile({})).toBeNull();
    expect(parseRuntimePercentile('nope')).toBeNull();
    expect(parseRuntimePercentile(null)).toBeNull();
  });

  it('reads an ambiguous 1 as the slowest percentile, not the fastest', () => {
    // 1 could be "1%" or the fraction 1.0; guessing the fraction would tell the
    // slowest submission on the board that it beat everyone.
    expect(parseRuntimePercentile({ percentile: 1, n: 40 })).toMatchObject({ percentile: 1 });
  });

  it('clamps a percentile that arrives outside 0–100', () => {
    expect(parseRuntimePercentile({ percentile: 140, n: 5 })).toMatchObject({ percentile: 100 });
    expect(parseRuntimePercentile({ percentile: -3, n: 5 })).toMatchObject({ percentile: 0 });
  });
});

describe('createRuntimePercentileApi', () => {
  it('prefers the per-submission path and falls back to an item query', async () => {
    const get = vi.fn(async () => ({ percentile: 50, sampleSize: 30 }));
    const api = createRuntimePercentileApi({ get });

    await api.read({ itemId: 'two-sum', language: 'go', runtimeMs: 120, submissionId: 's-1' });
    // Both routes are the ones learning/problem_stats_api.go registers; dropping
    // the /learning prefix or renaming problemId is a silently dead feature.
    expect(get).toHaveBeenLastCalledWith('/api/learning/submissions/s-1/percentile', undefined);

    await api.read({ itemId: 'two sum', language: 'Go', runtimeMs: 120.6 });
    expect(get).toHaveBeenLastCalledWith(
      '/api/learning/problem-stats/percentile?problemId=two+sum&language=go&runtimeMs=121',
      undefined,
    );
  });

  it('does not spend a request the server is bound to reject', async () => {
    // The item query requires a language: a runtime is only comparable within one.
    const get = vi.fn(async () => ({}));
    const api = createRuntimePercentileApi({ get });
    expect(await api.read({ itemId: 'two-sum', language: '  ', runtimeMs: 10 })).toBeNull();
    // A non-finite runtime would go out as `runtimeMs=NaN`.
    expect(await api.read({ itemId: 'two-sum', language: 'go', runtimeMs: NaN })).toBeNull();
    expect(await api.read({ itemId: 'two-sum', language: 'go', runtimeMs: Infinity })).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('reports an unreadable server as null rather than an empty ranking', async () => {
    const api = createRuntimePercentileApi({ get: async () => null });
    expect(await api.read({ itemId: 'two-sum', language: 'go', runtimeMs: 10 })).toBeNull();
  });

  it('does not call the server without an item', async () => {
    const get = vi.fn(async () => ({}));
    const api = createRuntimePercentileApi({ get });
    expect(await api.read({ itemId: '  ', language: 'go', runtimeMs: 10 })).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});
