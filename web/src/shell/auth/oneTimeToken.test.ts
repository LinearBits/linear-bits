/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createElement, StrictMode, type PropsWithChildren } from 'react';
import { useOneTimeToken } from './oneTimeToken';

function StrictWrapper({ children }: PropsWithChildren) {
  return createElement(StrictMode, null, children);
}

describe('useOneTimeToken', () => {
  beforeEach(() => {
    sessionStorage.clear();
    history.replaceState(null, '', '/activate');
  });

  it('consumes and removes a token only on its owning flow', () => {
    history.replaceState(null, '', '/redeem?token=gift-token');

    const other = renderHook(() => useOneTimeToken('activate'));
    expect(other.result.current[0]).toBe('');
    expect(location.search).toBe('?token=gift-token');
    other.unmount();

    const { result } = renderHook(() => useOneTimeToken('redeem'));
    expect(result.current[0]).toBe('gift-token');
    expect(location.pathname).toBe('/redeem');
    expect(location.search).toBe('');
  });

  it('keeps an opted-in token across a full-page sign-in round trip', () => {
    history.replaceState(null, '', '/redeem?token=gift-token');
    const first = renderHook(() => useOneTimeToken('redeem', { surviveRedirect: true }));
    expect(first.result.current[0]).toBe('gift-token');
    first.unmount();

    // OAuth returns to the stripped URL on a fresh page.
    history.replaceState(null, '', '/redeem?auth=success');
    const back = renderHook(() => useOneTimeToken('redeem', { surviveRedirect: true }));
    expect(back.result.current[0]).toBe('gift-token');

    act(() => back.result.current[1]());
    expect(back.result.current[0]).toBe('');
    back.unmount();
    const after = renderHook(() => useOneTimeToken('redeem', { surviveRedirect: true }));
    expect(after.result.current[0]).toBe('');
  });

  it('does not keep a token that did not ask to survive', () => {
    history.replaceState(null, '', '/activate?token=activation-token');
    const first = renderHook(() => useOneTimeToken('activate'));
    first.unmount();
    history.replaceState(null, '', '/activate');
    const back = renderHook(() => useOneTimeToken('activate'));
    expect(back.result.current[0]).toBe('');
  });

  it('keeps the stripped token on its route but clears it when that flow is left', () => {
    history.replaceState(null, '', '/activate?token=activation-token');
    const { result } = renderHook(() => useOneTimeToken('activate'));

    expect(result.current).toEqual(['activation-token', expect.any(Function), true]);
    expect(location.search).toBe('');

    act(() => {
      history.replaceState(null, '', '/activate?source=email');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current[0]).toBe('activation-token');

    act(() => {
      history.pushState(null, '', '/redeem?token=gift-token');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current[0]).toBe('');
    expect(result.current[2]).toBe(false);
    expect(location.search).toBe('?token=gift-token');

    act(() => {
      history.pushState(null, '', '/activate');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current[0]).toBe('');
    expect(result.current[2]).toBe(true);
  });

  it('retains the token through the StrictMode development remount', () => {
    history.replaceState(null, '', '/activate?token=strict-token');

    const { result } = renderHook(() => useOneTimeToken('activate'), {
      wrapper: StrictWrapper,
    });

    expect(result.current[0]).toBe('strict-token');
    expect(location.search).toBe('');
  });
});
