/**
 * @vitest-environment happy-dom
 */
import { cleanup, renderHook, act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearCoachHighlightsForAccount,
  deriveCoachHighlightKeys,
  registerCoachHighlights,
  removeCoachHighlightsForAnswer,
  resetCoachHighlightsForTests,
  useCoachHighlights,
} from './coachHighlights';

const ITEM = {
  id: 'coach-highlight-demo',
  kind: 'problem',
  title: 'Sorted target',
  summary: 'Find a target in a sorted array using two pointers.',
  tags: [],
  contentVersion: 'brief-v1',
} as unknown as Item;

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetCoachHighlightsForTests();
});

describe('saved AI Coach highlights', () => {
  it('keeps matched published terms only, hidden until requested, across a reload', () => {
    expect(
      registerCoachHighlights({
        accountId: 'learner-a',
        item: ITEM,
        historyId: 'answer-1',
        text: 'In the sorted array, move two pointers toward the target. My private note is mango.',
      }),
    ).toBe(true);
    const { result, unmount } = renderHook(() =>
      useCoachHighlights('learner-a', ITEM.id, ITEM.contentVersion),
    );
    expect(result.current.hasHighlights).toBe(true);
    expect(result.current.visible).toBe(false);
    expect(result.current.terms).toContain('array');
    const saved = localStorage.getItem(STORAGE_KEYS.AI_COACH_HIGHLIGHTS('learner-a')) ?? '';
    expect(saved).not.toContain('mango');
    expect(saved).not.toContain('private note');

    act(() => result.current.toggleVisible());
    expect(result.current.visible).toBe(true);
    unmount();
    resetCoachHighlightsForTests();
    const reloaded = renderHook(() =>
      useCoachHighlights('learner-a', ITEM.id, ITEM.contentVersion),
    );
    expect(reloaded.result.current.visible).toBe(true);
    expect(
      renderHook(() => useCoachHighlights('learner-b', ITEM.id, ITEM.contentVersion)).result.current
        .hasHighlights,
    ).toBe(false);
    expect(
      renderHook(() => useCoachHighlights('learner-a', ITEM.id, 'brief-v2')).result.current
        .hasHighlights,
    ).toBe(false);
  });

  it('removes only a deleted answer and clears the account without touching another account', () => {
    registerCoachHighlights({
      accountId: 'learner-a',
      item: ITEM,
      historyId: 'answer-array',
      text: 'An array is sorted.',
    });
    registerCoachHighlights({
      accountId: 'learner-a',
      item: ITEM,
      historyId: 'answer-pointer',
      text: 'Use two pointers.',
    });
    registerCoachHighlights({
      accountId: 'learner-b',
      item: ITEM,
      historyId: 'answer-other',
      text: 'Use an array.',
    });

    removeCoachHighlightsForAnswer({
      accountId: 'learner-a',
      itemId: ITEM.id,
      historyId: 'answer-array',
    });
    const a = renderHook(() => useCoachHighlights('learner-a', ITEM.id, ITEM.contentVersion));
    expect(a.result.current.terms).toContain('two pointer');
    expect(a.result.current.terms).not.toContain('array');
    act(() => clearCoachHighlightsForAccount('learner-a'));
    expect(a.result.current.hasHighlights).toBe(false);
    expect(
      renderHook(() => useCoachHighlights('learner-b', ITEM.id, ITEM.contentVersion)).result.current
        .hasHighlights,
    ).toBe(true);
  });

  it('anchors only to current published brief words, never arbitrary answer offsets', () => {
    const keys = deriveCoachHighlightKeys(
      [{ kind: 'description', label: 'Description', text: 'Move through the sorted array.' }],
      ['sorted', 'private secret'],
    );
    expect(keys.size).toBe(1);
    expect(keys.has('0:3')).toBe(true);
  });

  it('keeps a new highlight on screen when the browser refuses to store it', () => {
    const { result } = renderHook(() =>
      useCoachHighlights('learner-a', ITEM.id, ITEM.contentVersion),
    );
    const blocked = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    try {
      act(() => {
        registerCoachHighlights({
          accountId: 'learner-a',
          item: ITEM,
          historyId: 'answer-1',
          text: 'In the sorted array, move two pointers toward the target.',
        });
      });
      expect(result.current.hasHighlights).toBe(true);
    } finally {
      blocked.mockRestore();
    }
  });
});
