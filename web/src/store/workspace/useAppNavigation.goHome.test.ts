/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { useAppNavigation } from './useAppNavigation';

const MEMBER = {
  id: 'learner',
  plan_id: 'free',
  subscription_status: 'none',
  is_anonymous: false,
} as never;

describe('useAppNavigation goHome', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/plans');
    window.localStorage.clear();
    setLiveCatalog(staticCatalog, 'static');
  });

  it('takes a signed-in account to the unified home at /', () => {
    const { result } = renderHook(() => useAppNavigation(null, MEMBER));
    act(() => result.current.goHome());
    expect(window.location.pathname).toBe('/');
    expect(result.current.route).toBe('home');
  });

  it("keeps a guest on Learn's landing at /", () => {
    const { result } = renderHook(() => useAppNavigation(null));
    act(() => result.current.goHome());
    expect(window.location.pathname).toBe('/');
    expect(result.current.route).toBe('home');
  });

  it('navigates from the root to a legacy Learn section without adding an alias to history', () => {
    window.history.replaceState(null, '', '/');
    const { result } = renderHook(() => useAppNavigation(null));
    const length = window.history.length;
    act(() => result.current.navigateToAppUrl('/home/?ref=spring&ref=mail#recall'));
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/?ref=spring&ref=mail#recall',
    );
    expect(window.history.length).toBe(length + 1);
    expect(result.current.route).toBe('home');
  });

  it('treats a guest session account as a guest', () => {
    const guest = { ...(MEMBER as object), is_anonymous: true } as never;
    const { result } = renderHook(() => useAppNavigation(null, guest));
    act(() => result.current.goHome());
    expect(window.location.pathname).toBe('/');
  });
});
