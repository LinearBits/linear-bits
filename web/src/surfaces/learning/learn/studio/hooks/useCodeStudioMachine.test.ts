/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushPersistedDraftWritesForTests,
  loadPersistedDraft,
  savePersistedDraft,
} from '@/store/persistence/draftPersistence';
import { loadPhase } from '@/store/user-prefs';
import { useCodeStudioMachine } from './useCodeStudioMachine';

const personalization = vi.hoisted(() => ({ canSave: false, signedIn: false }));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/marks/useProblemMarksAccount')>();
  return {
    ...actual,
    usePersonalizationAccess: () => ({
      canMark: personalization.signedIn && personalization.canSave,
      canSave: personalization.canSave,
      needsSignIn: !personalization.signedIn,
      requireAccount: vi.fn(),
    }),
  };
});

const AV = { hasPieces: true };

function renderMachine(draftKey: string, itemId = 'two-sum') {
  return renderHook(() =>
    useCodeStudioMachine({
      itemId,
      active: 0,
      av: AV,
      draftKey,
      variantKey: 'go:hash',
      phaseLock: 'recall',
      setTimerRunning: vi.fn(),
      setTimerSec: vi.fn(),
    }),
  );
}

function typeDraft(result: { current: ReturnType<typeof useCodeStudioMachine> }, text: string) {
  act(() => {
    result.current.persistDraft(text);
  });
}

describe('useCodeStudioMachine — saving becomes available mid-attempt', () => {
  afterEach(() => {
    personalization.canSave = false;
    personalization.signedIn = false;
    flushPersistedDraftWritesForTests();
    localStorage.clear();
  });

  it('carries a temporary draft into browser storage for a guest', () => {
    const draftKey = 'draft:sign-in-carry';
    const { result, rerender } = renderMachine(draftKey);
    typeDraft(result, 'func twoSum() {}');

    personalization.canSave = true;
    rerender();

    expect(result.current.draft).toBe('func twoSum() {}');
    flushPersistedDraftWritesForTests();
    expect(loadPersistedDraft(draftKey, { itemSwitch: true })).toBe('func twoSum() {}');
  });

  it("keeps the account's saved draft when it already has one", () => {
    const draftKey = 'draft:sign-in-account-wins';
    savePersistedDraft(draftKey, 'account attempt');
    flushPersistedDraftWritesForTests();
    const { result, rerender } = renderMachine(draftKey);
    typeDraft(result, 'guest attempt');

    personalization.signedIn = true;
    personalization.canSave = true;
    rerender();

    expect(result.current.draft).toBe('account attempt');
  });

  it('keeps the phase the guest was in when the draft is carried over', () => {
    const draftKey = 'draft:sign-in-phase';
    const { result, rerender } = renderHook(() =>
      useCodeStudioMachine({
        itemId: 'phase-item',
        active: 0,
        av: AV,
        draftKey,
        variantKey: 'go:hash',
        setTimerRunning: vi.fn(),
        setTimerSec: vi.fn(),
      }),
    );
    expect(result.current.phase).toBe('reassemble');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      act(() => {
        result.current.goToPhase('recall');
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(result.current.phase).toBe('recall');
    typeDraft(result, 'typed while a guest');

    personalization.canSave = true;
    rerender();

    expect(result.current.draft).toBe('typed while a guest');
    expect(result.current.phase).toBe('recall');
    expect(loadPhase('phase-item', 'go:hash', AV, true)).toBe('recall');
  });
});

describe('useCodeStudioMachine — saving access lapses mid-attempt', () => {
  afterEach(() => {
    personalization.canSave = false;
    personalization.signedIn = false;
    flushPersistedDraftWritesForTests();
    localStorage.clear();
  });

  it('keeps the attempt on screen while access is lost, and saves what was typed meanwhile', () => {
    const draftKey = 'draft:access-lapse';
    personalization.canSave = true;
    personalization.signedIn = true;
    const { result, rerender } = renderMachine(draftKey, 'lapse-item');
    typeDraft(result, 'func twoSum() {');
    flushPersistedDraftWritesForTests();

    // An unverified session temporarily blocks saving while the learner is signed in.
    personalization.canSave = false;
    rerender();
    expect(result.current.draft).toBe('func twoSum() {');

    typeDraft(result, 'func twoSum() { return nil }');
    personalization.canSave = true;
    rerender();

    expect(result.current.draft).toBe('func twoSum() { return nil }');
    flushPersistedDraftWritesForTests();
    expect(loadPersistedDraft(draftKey, { itemSwitch: true })).toBe('func twoSum() { return nil }');
  });

  it('keeps the Recall phase through the lapse instead of falling back to Structure', () => {
    const draftKey = 'draft:access-lapse-phase';
    personalization.canSave = true;
    personalization.signedIn = true;
    const { result, rerender } = renderHook(() =>
      useCodeStudioMachine({
        itemId: 'lapse-phase-item',
        active: 0,
        av: AV,
        draftKey,
        variantKey: 'go:hash',
        setTimerRunning: vi.fn(),
        setTimerSec: vi.fn(),
      }),
    );
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      act(() => {
        result.current.goToPhase('recall');
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(result.current.phase).toBe('recall');

    personalization.canSave = false;
    rerender();
    expect(result.current.phase).toBe('recall');
  });

  it('drops the held attempt when the account signs out during the lapse', () => {
    const draftKey = 'draft:lapse-then-sign-out';
    personalization.canSave = true;
    personalization.signedIn = true;
    const { result, rerender } = renderMachine(draftKey, 'lapse-sign-out-item');
    typeDraft(result, 'account attempt');
    personalization.canSave = false;
    rerender();
    expect(result.current.draft).toBe('account attempt');

    personalization.signedIn = false;
    rerender();
    expect(result.current.draft).toBe('');
  });

  it("drops this tab's queued write when another tab's save is adopted", () => {
    const draftKey = 'draft:cross-tab-adopt';
    personalization.canSave = true;
    personalization.signedIn = true;
    const { result } = renderMachine(draftKey, 'cross-tab-item');
    typeDraft(result, 'this tab, older');

    localStorage.setItem(draftKey, 'other tab, newer');
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: draftKey,
          newValue: 'other tab, newer',
          storageArea: localStorage,
        }),
      );
    });
    flushPersistedDraftWritesForTests();

    expect(result.current.draft).toBe('other tab, newer');
    expect(localStorage.getItem(draftKey)).toBe('other tab, newer');
  });

  it('still clears the screen on a real sign-out', () => {
    const draftKey = 'draft:sign-out';
    personalization.canSave = true;
    personalization.signedIn = true;
    const { result, rerender } = renderMachine(draftKey, 'sign-out-item');
    typeDraft(result, 'account attempt');

    personalization.canSave = false;
    personalization.signedIn = false;
    rerender();
    expect(result.current.draft).toBe('');
  });
});
