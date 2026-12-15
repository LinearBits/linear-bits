// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));
const server = vi.hoisted(() => ({ current: undefined as unknown, asked: [] as boolean[] }));
vi.mock('@/platform/api/queries/learningStreakQueries', () => ({
  useLearningStreak: (signedIn: boolean) => {
    server.asked.push(signedIn);
    return signedIn ? server.current : undefined;
  },
}));

const { useAccountStreak } = await import('./useAccountStreak');

const account = { configured: true, loading: false, isAnonymous: false, userId: 'acct-1' };
const local = { '2026-12-10': 4 };

describe('useAccountStreak', () => {
  beforeEach(() => {
    auth.current = account;
    server.current = undefined;
    server.asked = [];
  });

  it("replaces the browser's days and streak with the server's for an account", () => {
    server.current = {
      timeZone: 'UTC',
      today: '2026-12-15',
      streak: 6,
      bestStreak: 6,
      activeToday: true,
      activeDays30: 6,
      days: [
        { date: '2026-12-14', count: 2 },
        { date: '2026-12-15', count: 0 },
      ],
      freezes: { dates: [], monthlyAllowance: 2, usedThisMonth: 0, tokensAvailable: 2 },
    };
    const { result } = renderHook(() => useAccountStreak(local, 1));
    expect(result.current.streak).toBe(6);
    expect(result.current.days).toEqual({ '2026-12-14': 2 });
    expect(result.current.server).toBe(server.current);
  });

  it('keeps the local record while the read is pending or failed', () => {
    const { result, rerender } = renderHook(() => useAccountStreak(local, 1));
    expect(result.current).toEqual({ days: local, streak: 1, server: null });
    server.current = null;
    rerender();
    expect(result.current).toEqual({ days: local, streak: 1, server: null });
  });

  it('never asks the server for a guest', () => {
    auth.current = { ...account, isAnonymous: true };
    const { result } = renderHook(() => useAccountStreak(local, 1));
    expect(result.current.streak).toBe(1);
    expect(server.asked.every((signedIn) => !signedIn)).toBe(true);
  });
});
