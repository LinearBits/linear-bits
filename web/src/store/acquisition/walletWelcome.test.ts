/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearWalletWelcome,
  markWalletWelcomePending,
  resetWalletWelcomeForTests,
  useWalletWelcomePending,
} from './walletWelcome';

describe('walletWelcome', () => {
  beforeEach(() => resetWalletWelcomeForTests());

  it('latches in place and tells a mounted reader', () => {
    const { result } = renderHook(() => useWalletWelcomePending());
    expect(result.current).toBe(false);

    act(() => markWalletWelcomePending());
    expect(result.current).toBe(true);

    act(() => clearWalletWelcome());
    expect(result.current).toBe(false);
  });

  it('survives the reload an OAuth sign-up comes back through', () => {
    markWalletWelcomePending();
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME)).toBe('1');

    // A fresh module state, same tab: only sessionStorage carries the latch.
    const { result } = renderHook(() => useWalletWelcomePending());
    expect(result.current).toBe(true);
  });

  it('belongs to the tab, not the browser', () => {
    markWalletWelcomePending();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_WALLET_WELCOME)).toBeNull();
  });
});
