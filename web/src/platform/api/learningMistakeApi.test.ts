import { afterEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult }));

import { activateStreakFreeze, getStreakFreezes } from './learningMistakeApi';

describe('streak freeze client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    platformFetchResult.mockReset();
  });

  it("reads and spends freezes on the browser's calendar", async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'Pacific/Auckland',
    } as Intl.ResolvedDateTimeFormatOptions);
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { freezes: [] } });

    await getStreakFreezes();
    await activateStreakFreeze('2026-11-25');

    expect(platformFetchResult).toHaveBeenNthCalledWith(
      1,
      '/api/learning/streak-freezes?tz=Pacific%2FAuckland',
    );
    expect(platformFetchResult).toHaveBeenNthCalledWith(
      2,
      '/api/learning/streak-freezes?tz=Pacific%2FAuckland',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ date: '2026-11-25' }) }),
    );
  });
});
