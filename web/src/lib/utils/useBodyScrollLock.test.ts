/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { resetBodyScrollLockForTests, useBodyScrollLock } from './useBodyScrollLock';

describe('useBodyScrollLock', () => {
  afterEach(() => {
    resetBodyScrollLockForTests();
  });

  it('keeps the body locked while a second overlay is still open', () => {
    document.body.style.overflow = 'auto';
    const first = renderHook(({ open }) => useBodyScrollLock(open), {
      initialProps: { open: true },
    });
    const second = renderHook(({ open }) => useBodyScrollLock(open), {
      initialProps: { open: true },
    });

    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');

    first.rerender({ open: false });
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overflow).toBe('hidden');

    second.rerender({ open: false });
    expect(document.body.style.overflow).toBe('auto');
    expect(document.documentElement.style.overflow).toBe('');
  });
});
