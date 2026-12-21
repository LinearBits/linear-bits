/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  focusTimerPhase,
  focusTimerRemaining,
  formatFocusTime,
  resetFocusTimer,
  startFocusTimer,
  toggleFocusTimer,
  useFocusTimer,
} from './focusTimer';
import { STORAGE_KEYS } from './storageKeys';

const MINUTE = 60_000;
const NOW = 1_800_000_000_000;

describe('focus timer', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: NOW });
  });
  afterEach(() => vi.useRealTimers());

  it('runs, pauses with the time left, resumes and finishes', () => {
    const { result } = renderHook(useFocusTimer);
    expect(focusTimerPhase(result.current, NOW)).toBe('idle');

    act(() => startFocusTimer(15, NOW));
    expect(focusTimerPhase(result.current, NOW)).toBe('running');
    act(() => toggleFocusTimer(NOW + 5 * MINUTE));
    expect(focusTimerPhase(result.current, NOW + 9 * MINUTE)).toBe('paused');
    expect(focusTimerRemaining(result.current, NOW + 9 * MINUTE)).toBe(10 * MINUTE);

    act(() => toggleFocusTimer(NOW + 20 * MINUTE));
    expect(focusTimerPhase(result.current, NOW + 29 * MINUTE)).toBe('running');
    expect(focusTimerPhase(result.current, NOW + 30 * MINUTE)).toBe('done');

    act(() => toggleFocusTimer(NOW + 31 * MINUTE));
    expect(result.current).toEqual({ minutes: 15, endsAt: null, remainingMs: 15 * MINUTE });
  });

  it('survives a reload and follows another tab', () => {
    const running = { minutes: 25, endsAt: NOW + MINUTE, remainingMs: 25 * MINUTE };
    localStorage.setItem(STORAGE_KEYS.FOCUS_TIMER, JSON.stringify(running));
    const { result } = renderHook(useFocusTimer);
    expect(result.current).toEqual(running);

    localStorage.setItem(
      STORAGE_KEYS.FOCUS_TIMER,
      JSON.stringify({ minutes: 5, endsAt: null, remainingMs: MINUTE }),
    );
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.FOCUS_TIMER }));
    });
    expect(result.current.minutes).toBe(5);
  });

  it('keeps "time’s up" for a while, then offers a fresh block', () => {
    const stored = (endsAt: number) =>
      JSON.stringify({ minutes: 15, endsAt, remainingMs: 15 * MINUTE });
    localStorage.setItem(STORAGE_KEYS.FOCUS_TIMER, stored(NOW - 5 * MINUTE));
    const { result, unmount } = renderHook(useFocusTimer);
    expect(focusTimerPhase(result.current, NOW)).toBe('done');
    unmount();

    localStorage.setItem(STORAGE_KEYS.FOCUS_TIMER, stored(NOW - 61 * MINUTE));
    const later = renderHook(useFocusTimer);
    expect(focusTimerPhase(later.result.current, NOW)).toBe('idle');
    expect(later.result.current.minutes).toBe(15);
  });

  it('ignores a stored value it cannot use', () => {
    localStorage.setItem(STORAGE_KEYS.FOCUS_TIMER, '{"minutes":-1,"endsAt":"soon"}');
    const { result } = renderHook(useFocusTimer);
    expect(result.current.minutes).toBe(25);
  });

  it('resets to the start of the chosen block', () => {
    const { result } = renderHook(useFocusTimer);
    act(() => startFocusTimer(45, NOW));
    act(() => resetFocusTimer());
    expect(result.current).toEqual({ minutes: 45, endsAt: null, remainingMs: 45 * MINUTE });
  });

  it('formats the time left, rounding a started second up', () => {
    expect(formatFocusTime(25 * MINUTE)).toBe('25:00');
    expect(formatFocusTime(61_001)).toBe('1:02');
    expect(formatFocusTime(0)).toBe('0:00');
  });
});
