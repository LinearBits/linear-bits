import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { fetchMlInsight, fetchMlTool, resetMlCacheForTests } from './mlApi';

const platformFetchResult = vi.hoisted(() => vi.fn());
let audience = 'user:a\u00000';

vi.mock('./platformClient', () => ({
  getPlatformFetchAudienceKey: () => audience,
  platformFetchResult: (...args: unknown[]) => platformFetchResult(...args),
}));

const studyTime = { top_slots: [{ weekday: 1, hour: 13 }] };

function answer(body: unknown) {
  return { ok: true, status: 200, data: body };
}

describe('mlApi', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
    resetMlCacheForTests(runtime);
    audience = 'user:a\u00000';
    platformFetchResult.mockReset();
  });

  it('posts insights to the module route and unwraps the envelope', async () => {
    platformFetchResult.mockResolvedValue(
      answer({ available: true, module: 'study_time', result: studyTime }),
    );

    const outcome = await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime);

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/ml/insights/study_time', {
      method: 'POST',
      body: JSON.stringify({ tz_offset_minutes: 0 }),
    });
    expect(outcome).toEqual({ available: true, module: 'study_time', result: studyTime });
  });

  it('posts tools to the tools route', async () => {
    platformFetchResult.mockResolvedValue(
      answer({
        available: true,
        module: 'codelang',
        result: { lang: 'python', confidence: 1, top: [] },
      }),
    );

    const outcome = await fetchMlTool('codelang', { code: 'print(1)' }, runtime);

    expect(platformFetchResult.mock.calls[0]?.[0]).toBe('/api/learning/ml/tools/codelang');
    expect(outcome.available && outcome.result.lang).toBe('python');
  });

  it('dedupes in-flight and resolved requests for the same payload', async () => {
    platformFetchResult.mockResolvedValue(
      answer({ available: true, module: 'study_time', result: studyTime }),
    );

    const [a, b] = await Promise.all([
      fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime),
      fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime),
    ]);
    await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime);
    await fetchMlInsight('study_time', { tz_offset_minutes: 60 }, runtime);

    expect(a).toEqual(b);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('passes available:false through and caches the refusal', async () => {
    platformFetchResult.mockResolvedValue(answer({ available: false, reason: 'meter_exhausted' }));

    const first = await fetchMlInsight('study_time', { tz_offset_minutes: 120 }, runtime);
    const second = await fetchMlInsight('study_time', { tz_offset_minutes: 120 }, runtime);

    expect(first).toEqual({ available: false, reason: 'meter_exhausted' });
    expect(second).toEqual(first);
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('folds transport failures into a transient refusal that is not cached', async () => {
    platformFetchResult
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'down' })
      .mockResolvedValueOnce(answer({ available: true, module: 'study_time', result: studyTime }));

    const first = await fetchMlInsight('study_time', { tz_offset_minutes: 60 }, runtime);
    const second = await fetchMlInsight('study_time', { tz_offset_minutes: 60 }, runtime);

    expect(first).toEqual({ available: false, reason: 'http_503', transient: true });
    expect(second.available).toBe(true);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('treats a non-Pro refusal as a stable answer', async () => {
    platformFetchResult.mockResolvedValue({ ok: false, status: 402, error: 'pro' });

    expect(await fetchMlInsight('study_time', { tz_offset_minutes: 120 }, runtime)).toEqual({
      available: false,
      reason: 'http_402',
    });
    await fetchMlInsight('study_time', { tz_offset_minutes: 120 }, runtime);
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
  });

  it('drops cached answers when the audience changes (sign-out / account switch)', async () => {
    platformFetchResult
      .mockResolvedValueOnce(answer({ available: true, module: 'study_time', result: studyTime }))
      .mockResolvedValueOnce(answer({ available: false, reason: 'pad_unconfigured' }));

    const signedIn = await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime);
    audience = 'anon\u00001';
    const after = await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime);

    expect(signedIn.available).toBe(true);
    expect(after).toEqual({ available: false, reason: 'pad_unconfigured' });
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('rejects a malformed envelope without throwing', async () => {
    platformFetchResult.mockResolvedValue(answer({ available: true, result: 'nope' }));
    expect(await fetchMlTool('codelang', { code: 'print(1)' }, runtime)).toEqual({
      available: false,
      reason: 'malformed_response',
    });
  });

  it('refuses oversized tool bodies and unknown modules without a request', async () => {
    const huge = await fetchMlTool('approach', { code: 'x'.repeat(70 * 1024) }, runtime);
    const unknown = await fetchMlInsight('churn' as never, {} as never, runtime);

    expect(huge).toEqual({ available: false, reason: 'payload_too_large' });
    expect(unknown).toEqual({ available: false, reason: 'unknown_module' });
    expect(platformFetchResult).not.toHaveBeenCalled();
  });

  it('stops asking every module once the gateway says the service is off or the meter is spent', async () => {
    platformFetchResult.mockResolvedValue(
      answer({ available: false, reason: 'daily model budget reached' }),
    );

    await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime);
    const tool = await fetchMlTool('codelang', { code: 'print(1)' }, runtime);
    const other = await fetchMlInsight('study_time', { tz_offset_minutes: 60 }, runtime);

    expect(tool).toEqual({ available: false, reason: 'daily model budget reached' });
    expect(other).toEqual({ available: false, reason: 'daily model budget reached' });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);

    // Another account is not held to the first one's spent meter.
    audience = 'user:b\u00000';
    platformFetchResult.mockResolvedValue(
      answer({ available: true, module: 'study_time', result: studyTime }),
    );
    expect((await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime)).available).toBe(
      true,
    );
  });

  it('keeps a missing Pad service from holding back the tools, which never call it', async () => {
    platformFetchResult
      .mockResolvedValueOnce(answer({ available: false, reason: 'pad ML service not configured' }))
      .mockResolvedValueOnce(
        answer({
          available: true,
          module: 'codelang',
          result: { lang: 'python', confidence: 1, top: [] },
        }),
      );

    await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime);
    const other = await fetchMlInsight('study_time', { tz_offset_minutes: 60 }, runtime);
    const tool = await fetchMlTool('codelang', { code: 'print(1)' }, runtime);

    expect(other).toEqual({ available: false, reason: 'pad ML service not configured' });
    expect(tool.available).toBe(true);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('asks again once the service-wide refusal has aged out', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.parse('2026-11-02T12:00:00Z'));
      platformFetchResult.mockResolvedValueOnce(
        answer({ available: false, reason: 'pad ML service not configured' }),
      );
      await fetchMlInsight('study_time', { tz_offset_minutes: 120 }, runtime);
      vi.setSystemTime(Date.parse('2026-11-02T12:04:00Z'));
      platformFetchResult.mockResolvedValueOnce(
        answer({ available: true, module: 'study_time', result: studyTime }),
      );
      expect(
        (await fetchMlInsight('study_time', { tz_offset_minutes: 60 }, runtime)).available,
      ).toBe(true);
      expect(platformFetchResult).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a module-specific refusal to its own payload', async () => {
    platformFetchResult
      .mockResolvedValueOnce(answer({ available: false, reason: 'model not deployed' }))
      .mockResolvedValueOnce(answer({ available: true, module: 'study_time', result: studyTime }));

    await fetchMlInsight('study_time', { tz_offset_minutes: 120 }, runtime);
    expect((await fetchMlInsight('study_time', { tz_offset_minutes: 0 }, runtime)).available).toBe(
      true,
    );
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('survives a thrown transport error', async () => {
    platformFetchResult.mockRejectedValue(new Error('boom'));
    expect(await fetchMlTool('complexity', { code: 'for(;;){}' }, runtime)).toEqual({
      available: false,
      reason: 'network_error',
      transient: true,
    });
  });
});
