// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  canSpeculateSignedInSession,
  readSignedInHint,
  readSignedInOwner,
  subscribeSignedInHintCleared,
  writeSignedInHint,
} from '@/store/auth/signedInHint';

describe('signedInHint', () => {
  beforeEach(() => localStorage.clear());

  it('reads false when nothing was ever verified', () => {
    expect(readSignedInHint()).toBe(false);
  });

  it('remembers a verified account and forgets it on sign-out / anonymous', () => {
    writeSignedInHint(true, 'profile-1');
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT)).toBe('1');
    expect(readSignedInHint()).toBe(true);
    expect(readSignedInOwner()).toBe('profile-1');
    writeSignedInHint(false);
    expect(localStorage.getItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT)).toBeNull();
    expect(readSignedInHint()).toBe(false);
    expect(readSignedInOwner()).toBeNull();
  });

  it('treats any value other than the literal flag as no hint', () => {
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, 'true');
    expect(readSignedInHint()).toBe(false);
  });

  it('only speculates account fetches while auth is loading and a hint is set', () => {
    expect(canSpeculateSignedInSession({ loading: true })).toBe(false);
    writeSignedInHint(true);
    expect(canSpeculateSignedInSession({ loading: true })).toBe(true);
    expect(canSpeculateSignedInSession({ loading: true, authUnavailable: true })).toBe(false);
    expect(canSpeculateSignedInSession({ loading: false })).toBe(false);
  });

  it('notifies subscribers when auth clears the signed-in hint', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSignedInHintCleared(listener);
    writeSignedInHint(true);
    expect(listener).not.toHaveBeenCalled();
    writeSignedInHint(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    writeSignedInHint(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
