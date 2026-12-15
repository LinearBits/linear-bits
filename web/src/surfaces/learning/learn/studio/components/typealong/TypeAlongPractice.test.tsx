/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { disposeSession, ensureSession, startSessionAt } from '@/store/typealong/typeAlongSession';
import { TypeAlongRunScope, useArmedConfirm } from './TypeAlongPractice';

afterEach(() => {
  cleanup();
  disposeSession('scope');
});

it('keeps the drill percentage, which moves on most keys, out of the live region', () => {
  ensureSession('scope', {
    reference: 'a := 1\nb := 2\nc := 3\nd := 4',
    lang: 'go',
    itemId: 'scope',
    langIdx: 0,
    tags: undefined,
    timeLabel: undefined,
    spaceLabel: undefined,
    difficulty: undefined,
    savePersonalization: false,
  });
  startSessionAt('scope', { from: 1, to: 2 });
  render(<TypeAlongRunScope sessionId="scope" onStarted={() => {}} />);

  const status = screen.getByRole('status');
  expect(status.textContent).toContain('Drilling');
  const pct = status.querySelector('.tal-scope__pct');
  expect(pct?.textContent).toContain('0%');
  expect(pct?.getAttribute('aria-hidden')).toBe('true');
});

it('runs a record reset only on a second click, and disarms on blur or timeout', () => {
  vi.useFakeTimers();
  try {
    const run = vi.fn();
    const { result } = renderHook(() => useArmedConfirm(run));

    act(() => result.current.onClick());
    expect(run).not.toHaveBeenCalled();
    expect(result.current.armed).toBe(true);
    act(() => result.current.onBlur());
    expect(result.current.armed).toBe(false);

    act(() => result.current.onClick());
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current.armed).toBe(false);
    act(() => result.current.onClick());
    act(() => result.current.onClick());
    expect(run).toHaveBeenCalledTimes(1);
    expect(result.current.armed).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
