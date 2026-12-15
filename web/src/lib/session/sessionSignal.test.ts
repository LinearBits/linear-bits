import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  publishSessionUnauthorized,
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from './sessionSignal';

afterEach(() => {
  resetSessionSignalForTests();
});

describe('session unauthorized signal', () => {
  it('delivers the failing path to every subscriber', () => {
    const first = vi.fn();
    const second = vi.fn();
    subscribeSessionUnauthorized(first);
    subscribeSessionUnauthorized(second);

    publishSessionUnauthorized('/api/learn/progress');

    expect(first).toHaveBeenCalledWith('/api/learn/progress');
    expect(second).toHaveBeenCalledWith('/api/learn/progress');
  });

  it('stops delivering after unsubscribe', () => {
    const listener = vi.fn();
    const off = subscribeSessionUnauthorized(listener);
    off();

    publishSessionUnauthorized('/api/auth/me');

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps notifying the rest when one subscriber throws', () => {
    // The publisher is inside a fetch response path — a listener bug must not
    // take down the request that reported the 401.
    const survivor = vi.fn();
    subscribeSessionUnauthorized(() => {
      throw new Error('boom');
    });
    subscribeSessionUnauthorized(survivor);

    expect(() => publishSessionUnauthorized('/api/learn/notes')).not.toThrow();
    expect(survivor).toHaveBeenCalledTimes(1);
  });
});
