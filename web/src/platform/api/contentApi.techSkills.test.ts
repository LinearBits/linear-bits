import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  platformAuthRequest: vi.fn(),
  platformFetch: vi.fn(),
  platformFetchResult,
}));

import { pullTechSkills } from './contentApi';

const CATALOG = { categories: [], skills: [] };

// Each case starts well past the previous one's freshness window.
let clock = Date.now();

describe('pullTechSkills', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clock += 10 * 60_000;
    vi.setSystemTime(clock);
    platformFetchResult.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares one request across a quick remount, then revalidates', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: CATALOG });

    const first = pullTechSkills();
    const second = pullTechSkills();
    expect(second).toBe(first);
    await first;
    expect(await pullTechSkills()).toEqual({ ok: true, status: 200, data: CATALOG });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);
    expect(platformFetchResult).toHaveBeenCalledWith('/api/tech-skills', { cache: 'no-store' });

    vi.advanceTimersByTime(31_000);
    await pullTechSkills();
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed pull', async () => {
    platformFetchResult
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'offline' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: CATALOG });

    expect((await pullTechSkills()).ok).toBe(false);
    expect((await pullTechSkills()).ok).toBe(true);
    expect(platformFetchResult).toHaveBeenCalledTimes(2);
  });
});
