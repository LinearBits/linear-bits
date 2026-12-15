/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCodeStudioTimer } from './useCodeStudioTimer';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useCodeStudioTimer', () => {
  it('removes the visibility listener when the studio unmounts', () => {
    const added: EventListener[] = [];
    const add = vi
      .spyOn(document, 'addEventListener')
      .mockImplementation((type, listener, options) => {
        if (type === 'visibilitychange' && typeof listener === 'function') added.push(listener);
        return Document.prototype.addEventListener.call(document, type, listener, options);
      });
    const remove = vi.spyOn(document, 'removeEventListener');

    const first = renderHook(() => useCodeStudioTimer('two-sum', 0));
    const firstListener = added.at(-1);
    expect(firstListener).toBeTypeOf('function');
    first.unmount();
    expect(remove).toHaveBeenCalledWith('visibilitychange', firstListener);

    added.length = 0;
    add.mockClear();
    remove.mockClear();
    const second = renderHook(() => useCodeStudioTimer('two-sum', 1));
    const secondListener = added.at(-1);
    expect(secondListener).toBeTypeOf('function');
    expect(secondListener).not.toBe(firstListener);
    expect(remove).not.toHaveBeenCalled();
    second.unmount();
    expect(remove).toHaveBeenCalledWith('visibilitychange', secondListener);
  });
});
