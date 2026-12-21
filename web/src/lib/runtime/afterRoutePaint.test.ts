// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterRoutePaint } from './afterRoutePaint';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestIdleCallback', undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('afterRoutePaint', () => {
  it('waits for the route to replace its skeleton', () => {
    const task = vi.fn();
    document.body.innerHTML = '<main data-route="jobs"><div data-route-skeleton></div></main>';
    afterRoutePaint(task);
    vi.advanceTimersByTime(1_000);
    expect(task).not.toHaveBeenCalled();
    document.querySelector('[data-route-skeleton]')!.remove();
    vi.advanceTimersByTime(200);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('runs anyway on a route that never settles', () => {
    const task = vi.fn();
    afterRoutePaint(task);
    vi.advanceTimersByTime(5_000);
    expect(task).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_500);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('never runs after it is cancelled', () => {
    const task = vi.fn();
    document.body.innerHTML = '<main data-route="jobs"></main>';
    afterRoutePaint(task)();
    vi.advanceTimersByTime(10_000);
    expect(task).not.toHaveBeenCalled();
  });
});
