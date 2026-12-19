// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CountdownTimer,
  describeCountdown,
  formatCountdownCompact,
  getCountdownParts,
} from './CountdownTimer';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const D = 86_400_000;
const H = 3_600_000;
const M = 60_000;
const S = 1000;

describe('getCountdownParts', () => {
  it('splits the remaining time into units', () => {
    expect(getCountdownParts(2 * D + 3 * H + 4 * M + 5 * S, 0)).toEqual({
      days: 2,
      hours: 3,
      minutes: 4,
      seconds: 5,
      totalMs: 2 * D + 3 * H + 4 * M + 5 * S,
      done: false,
    });
  });

  it('rounds partial seconds up and is done only at zero', () => {
    expect(getCountdownParts(400, 0)).toMatchObject({ seconds: 1, done: false });
    expect(getCountdownParts(0, 0)).toMatchObject({ seconds: 0, done: true, totalMs: 0 });
    expect(getCountdownParts(0, 5000)).toMatchObject({ totalMs: 0, done: true });
    expect(getCountdownParts(Number.NaN, 0).done).toBe(true);
  });

  it('formats compact and spoken summaries', () => {
    const parts = getCountdownParts(2 * D + 3 * H + 4 * M + 5 * S, 0);
    expect(formatCountdownCompact(parts)).toBe('2d 03:04:05');
    expect(formatCountdownCompact(getCountdownParts(4 * M + 5 * S, 0))).toBe('00:04:05');
    expect(describeCountdown(parts)).toBe('2 days, 3 hours, 4 minutes');
    expect(describeCountdown(getCountdownParts(42 * S, 0))).toBe('42 seconds');
    expect(describeCountdown(getCountdownParts(0, 0))).toBe('Time is up');
  });
});

describe('CountdownTimer', () => {
  it('ticks each second, exposes a timer summary, and fires onComplete once', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'Date'] });
    vi.setSystemTime(0);
    const onComplete = vi.fn();
    render(<CountdownTimer target={3 * S} compact onComplete={onComplete} />);
    const timer = screen.getByRole('timer');
    expect(timer.textContent).toBe('00:00:03');
    expect(timer.getAttribute('aria-label')).toBe('Time remaining: 3 seconds');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(timer.textContent).toBe('00:00:02');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(timer.textContent).toBe('00:00:00');
    expect(timer.dataset.done).toBe('true');
    expect(timer.getAttribute('aria-label')).toBe('Time remaining: Time is up');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('renders labelled segments and hides zero days unless asked', () => {
    const now = () => 0;
    const { container, rerender } = render(
      <CountdownTimer target={new Date(H + 2 * M + 3 * S)} now={now} />,
    );
    expect(container.querySelector('[data-segment="days"]')).toBeNull();
    expect(container.querySelector('[data-segment="hours"]')?.textContent).toBe('01Hours');
    expect(container.querySelector('[data-segment="seconds"]')?.textContent).toBe('03Seconds');
    rerender(
      <CountdownTimer
        target={new Date(H + 2 * M + 3 * S)}
        now={now}
        showZeroDays
        labels={{ days: 'd' }}
        label="Sale ends in"
      />,
    );
    expect(container.querySelector('[data-segment="days"]')?.textContent).toBe('0d');
    expect(screen.getByRole('timer').getAttribute('aria-label')).toBe(
      'Sale ends in: 1 hour, 2 minutes',
    );
  });

  it('fires onComplete on mount for a past target and cleans up its interval on unmount', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(10_000);
    const onComplete = vi.fn();
    const { unmount } = render(<CountdownTimer target={5000} onComplete={onComplete} />);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    unmount();

    render(<CountdownTimer target={60_000} />);
    expect(vi.getTimerCount()).toBe(1);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });
});
