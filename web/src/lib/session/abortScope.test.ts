import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combinedAbortScope } from './abortScope';

describe('combinedAbortScope', () => {
  const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, 'any')!;
  beforeEach(() => {
    Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
  });
  afterEach(() => {
    if (descriptor) Object.defineProperty(AbortSignal, 'any', descriptor);
    else Reflect.deleteProperty(AbortSignal, 'any');
  });
  it('propagates either cancellation and removes both source listeners', () => {
    const first = new AbortController();
    const second = new AbortController();
    const removedFirst = vi.spyOn(first.signal, 'removeEventListener');
    const removedSecond = vi.spyOn(second.signal, 'removeEventListener');
    const scope = combinedAbortScope([first.signal, second.signal]);
    const reason = new DOMException('Account departed', 'AbortError');
    second.abort(reason);
    expect(scope.signal.aborted).toBe(true);
    expect(() => scope.assertActive()).toThrow(reason);
    expect(removedFirst).toHaveBeenCalledOnce();
    expect(removedSecond).toHaveBeenCalledOnce();
  });

  it('still rejects a cancelled source after completion cleanup', () => {
    const controller = new AbortController();
    const scope = combinedAbortScope([controller.signal]);
    scope.cleanup();
    controller.abort();
    expect(() => scope.assertActive()).toThrow();
  });

  it('rejects already aborted sources without retaining earlier listeners', () => {
    const first = new AbortController();
    const second = new AbortController();
    const removedFirst = vi.spyOn(first.signal, 'removeEventListener');
    second.abort();
    const scope = combinedAbortScope([first.signal, second.signal]);
    expect(scope.signal.aborted).toBe(true);
    expect(removedFirst).toHaveBeenCalledOnce();
  });
});
