// @vitest-environment happy-dom
import { type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PersonalizationScopeProvider } from '@/store/user-prefs/personalizationScope';
import { getPrefs, patchPrefs, useTypeAlongPrefs } from './typeAlongSession';

describe('type-along prefs scope', () => {
  it('points imperative writes back at saved prefs after a temporary reader unmounts', () => {
    const temporary = ({ children }: { children: ReactNode }) => (
      <PersonalizationScopeProvider enabled={false}>{children}</PersonalizationScopeProvider>
    );
    const { unmount } = renderHook(() => useTypeAlongPrefs(), { wrapper: temporary });
    patchPrefs({ zen: true });
    expect(getPrefs(true).zen).not.toBe(true);
    unmount();

    patchPrefs({ zen: true });
    expect(getPrefs(true).zen).toBe(true);
    patchPrefs({ zen: false });
  });
});
