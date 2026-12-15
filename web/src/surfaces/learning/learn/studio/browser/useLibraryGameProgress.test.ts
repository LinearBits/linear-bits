// @vitest-environment happy-dom
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';

const platform = vi.hoisted(() => ({ pullProgress: vi.fn() }));

vi.mock('@/platform', () => ({
  isPlatformConfigured: () => Promise.resolve(true),
  platformFetch: () => Promise.resolve(null),
  platformFetchResult: () => Promise.resolve({ ok: false, status: 0 }),
  pullProgress: () => platform.pullProgress(),
  pushProgress: () => Promise.resolve({ ok: true, retryable: false, status: 200 }),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ userId: 'u1', isAnonymous: false, loading: false }),
}));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({ savesToAccount: true, pending: false }),
}));

import { clearDojoProgress } from '@/store/dojo/dojoProgress';
import { resetDojoProgressSync } from '@/store/dojo/dojoProgressSync';
import { useLibraryGameProgress } from '@/hooks/useLibraryGameProgress';

const TWO_SUM = {
  id: 'two-sum-sorted',
  kind: 'problem',
  pluginId: 'two-sum-sorted',
  title: 'Two sum II',
} as unknown as Item;

afterEach(() => {
  clearDojoProgress();
  resetDojoProgressSync();
  platform.pullProgress.mockReset();
});

describe('useLibraryGameProgress', () => {
  it('shows the account’s synced levels on a fresh device without a game opening first', async () => {
    platform.pullProgress.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          problemId: 'dojo:problem-arcade:two-sum-sorted',
          attempts: 2,
          correct: 5,
          streak: 2,
          bestStreak: 5,
          mastered: false,
          lastAttemptAt: '2026-10-30T10:00:00Z',
          updatedAt: '2026-10-30T10:00:00Z',
        },
      ],
    });

    const { result } = renderHook(() => useLibraryGameProgress());
    expect(result.current(TWO_SUM)?.completed).toBe(0);

    await waitFor(() => expect(result.current(TWO_SUM)?.completed).toBe(2));
    expect(platform.pullProgress).toHaveBeenCalledTimes(1);
  });
});
