import { afterEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult }));

import {
  fetchLearningStreak,
  learningStreakDayMap,
  type LearningStreak,
} from './learningActivityApi';

describe('learning streak client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    platformFetchResult.mockReset();
  });

  it("asks for the account streak in the browser's zone", async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: 'Asia/Kolkata',
    } as Intl.ResolvedDateTimeFormatOptions);
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { streak: 2 } });

    await fetchLearningStreak();

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/streak?tz=Asia%2FKolkata', {
      cache: 'no-store',
    });
  });

  it('turns the streak days into the day map heatmaps read', () => {
    const streak = {
      days: [
        { date: '2026-12-13', count: 3 },
        { date: '2026-12-14', count: 0 },
        { date: '2026-12-15', count: 1 },
      ],
    } as LearningStreak;
    expect(learningStreakDayMap(streak)).toEqual({ '2026-12-13': 3, '2026-12-15': 1 });
  });
});
