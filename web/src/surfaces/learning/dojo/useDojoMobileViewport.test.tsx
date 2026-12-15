/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const useMediaQuery = vi.hoisted(() => vi.fn(() => true));

vi.mock('@/lib/utils/useMediaQuery', () => ({ useMediaQuery }));

import { DOJO_MOBILE_VIEWPORT_QUERY, useDojoMobileViewport } from './useDojoMobileViewport';

describe('useDojoMobileViewport', () => {
  it('covers compact and touch-first layouts', () => {
    const { result } = renderHook(() => useDojoMobileViewport());

    expect(result.current).toBe(true);
    expect(useMediaQuery).toHaveBeenCalledWith(DOJO_MOBILE_VIEWPORT_QUERY);
    expect(DOJO_MOBILE_VIEWPORT_QUERY).toContain('max-width: 959px');
    expect(DOJO_MOBILE_VIEWPORT_QUERY).toContain('(pointer: coarse)');
    // A touchscreen desktop has a coarse pointer AVAILABLE and a fine primary
    // one. Matching on `any-pointer` treated it as a phone and hid every
    // keyboard-only dojo from a machine with a hardware keyboard attached.
    expect(DOJO_MOBILE_VIEWPORT_QUERY).not.toContain('any-pointer');
  });
});
