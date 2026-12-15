/** @vitest-environment happy-dom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  readAiCoachOptIn,
  resetAiCoachPreferencesForTests,
  setAiCoachOptIn,
  useAiCoachOptIn,
} from './aiCoachPreferences';

function fullStorage(): Storage {
  return {
    length: 0,
    clear: () => undefined,
    getItem: () => null,
    key: () => null,
    removeItem: () => undefined,
    setItem: () => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  resetAiCoachPreferencesForTests();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AI Coach account consent', () => {
  it('starts on for each verified learner and stays off before identity settles', () => {
    const a = renderHook(() => useAiCoachOptIn('learner-a'));
    const b = renderHook(() => useAiCoachOptIn('learner-b'));
    const pending = renderHook(() => useAiCoachOptIn(null));
    expect(a.result.current).toBe(true);
    expect(b.result.current).toBe(true);
    expect(pending.result.current).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT('learner-a'))).toBeNull();
  });

  it('keeps an opt-out and later opt-in with the account that chose them', () => {
    const a = renderHook(() => useAiCoachOptIn('learner-a'));
    const b = renderHook(() => useAiCoachOptIn('learner-b'));

    act(() => setAiCoachOptIn('learner-a', false));
    expect(a.result.current).toBe(false);
    expect(b.result.current).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT('learner-a'))).toBe('0');

    act(() => setAiCoachOptIn('learner-a', true));
    expect(a.result.current).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT('learner-a'))).toBe('1');
    expect(readAiCoachOptIn('learner-b')).toBe(true);
  });

  it('requires an explicit in-session choice when storage cannot be read', () => {
    vi.stubGlobal('localStorage', {
      ...fullStorage(),
      getItem: () => {
        throw new DOMException('storage blocked', 'SecurityError');
      },
    });
    const a = renderHook(() => useAiCoachOptIn('learner-a'));
    expect(a.result.current).toBe(false);

    act(() => setAiCoachOptIn('learner-a', true));
    expect(a.result.current).toBe(true);

    act(() =>
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEYS.AI_COACH_OPT_IN_ACCOUNT('learner-a'),
          newValue: '0',
        }),
      ),
    );
    expect(a.result.current).toBe(false);
  });

  it('keeps an opt-out in memory when storage rejects the write', () => {
    vi.stubGlobal('localStorage', fullStorage());
    const a = renderHook(() => useAiCoachOptIn('learner-a'));

    act(() => setAiCoachOptIn('learner-a', false));
    expect(a.result.current).toBe(false);
    expect(readAiCoachOptIn('learner-a')).toBe(false);

    act(() => window.dispatchEvent(new StorageEvent('storage', { key: null })));
    expect(a.result.current).toBe(false);
  });
});
