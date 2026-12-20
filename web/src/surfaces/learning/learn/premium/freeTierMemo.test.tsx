// @vitest-environment happy-dom

import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const freeSetState: {
  enabled: boolean;
  itemIds: string[];
  guestTasteCount: number;
  rules: { difficulties: string[]; courseIds: string[]; courseTitles: Record<string, string> };
} = {
  enabled: true,
  itemIds: [],
  guestTasteCount: 1,
  rules: {
    difficulties: ['Easy'],
    courseIds: ['design'],
    courseTitles: { design: 'System Design' },
  },
};
vi.mock('@/hooks/useFreeSetConfig', () => ({ useFreeSetConfig: () => freeSetState }));
vi.mock('./premiumFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./premiumFeatures')>();
  return {
    ...actual,
    usePremiumFeature: () => ({
      allowed: false,
      loading: false,
      resolved: true,
      minPlan: 'pro' as const,
      sessionExpired: false,
    }),
  };
});

import { useFreeTierHighlight, useFreeTierPolicy } from './freeTier';

/**
 * The policy object is a dependency of consumers' memos and effects — the
 * landing page keys its FAQ memo off it, and the badge hosts key per-item
 * predicates off `isFree`. A hook that returns a fresh object every render
 * makes all of those no-ops, and the way that happens is subtle: an inline
 * `() => undefined` parameter default is a new function per call, so it churns
 * the hook's own dependency list. This pins the identity instead of the shape.
 */
describe('free-tier policy identity', () => {
  it('is stable across re-renders when nothing changed', () => {
    const seen: unknown[] = [];
    function Probe() {
      seen.push(useFreeTierPolicy());
      return null;
    }
    const { rerender } = render(<Probe />);
    rerender(<Probe />);
    rerender(<Probe />);
    expect(seen).toHaveLength(3);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[2]).toBe(seen[0]);
  });

  it('stays stable through the badge-gate wrapper too', () => {
    const seen: unknown[] = [];
    function Probe() {
      seen.push(useFreeTierHighlight());
      return null;
    }
    const { rerender } = render(<Probe />);
    rerender(<Probe />);
    expect(seen[1]).toBe(seen[0]);
  });

  it('still recomputes when the published policy changes', () => {
    const seen: { summary: string }[] = [];
    function Probe() {
      seen.push(useFreeTierPolicy());
      return null;
    }
    const { rerender } = render(<Probe />);
    freeSetState.rules = {
      difficulties: ['Easy', 'Medium'],
      courseIds: [],
      courseTitles: {},
    };
    rerender(<Probe />);
    expect(seen[1]).not.toBe(seen[0]);
    expect(seen[1]!.summary).toBe(
      'Open every problem, Python reference solution, lesson, topic checkpoint, and Memory Room free with an account, or explore Easy problems without signing in. Pro adds account sync, hosted runs, and AI coaching.',
    );
  });
});

/**
 * `isFree` is the actual per-item predicate the Library table, MobileBrowse,
 * CourseTree, and CategoryGrid call to decide whether to paint a Free badge —
 * none of the identity tests above ever invoke it. It carries one documented
 * special case worth pinning on its own: a difficulty rule frees a PROBLEM,
 * never a reading or quiz, because those are never practice-gated in the
 * first place — only a whole-course rule can badge one of those free.
 */
describe('useFreeTierPolicy().isFree', () => {
  beforeEach(() => {
    freeSetState.enabled = true;
    freeSetState.rules = {
      difficulties: ['Easy'],
      courseIds: ['design'],
      courseTitles: { design: 'System Design' },
    };
  });

  function isFreeOf(item: Parameters<ReturnType<typeof useFreeTierPolicy>['isFree']>[0]) {
    let result = false;
    function Probe() {
      result = useFreeTierPolicy().isFree(item);
      return null;
    }
    render(<Probe />);
    return result;
  }

  it('frees a problem matching the difficulty rule', () => {
    expect(isFreeOf({ kind: 'problem', courseId: 'arrays', difficulty: 'Easy' })).toBe(true);
  });

  it('does NOT let a difficulty rule free a reading, even in a rule-matched difficulty', () => {
    // Readings carry no difficulty of their own in this predicate's contract
    // (isFree passes none through for non-problem items) — but even a
    // reading item that happened to carry item.difficulty='Easy' must not
    // ride the rule, because readings are never practice-gated to begin with.
    expect(isFreeOf({ kind: 'reading', courseId: 'arrays', difficulty: 'Easy' })).toBe(false);
    expect(isFreeOf({ kind: 'quiz', courseId: 'arrays', difficulty: 'Easy' })).toBe(false);
  });

  it('lets a whole-course rule free a reading — how a lesson-only micro-course badges free', () => {
    expect(isFreeOf({ kind: 'reading', courseId: 'design' })).toBe(true);
    expect(isFreeOf({ kind: 'quiz', courseId: 'design' })).toBe(true);
  });

  it('keeps foundational problems free while suppressing disabled chapter rules', () => {
    freeSetState.enabled = false;
    expect(isFreeOf({ kind: 'problem', courseId: 'design', difficulty: 'Easy' })).toBe(true);
    expect(isFreeOf({ kind: 'reading', courseId: 'design' })).toBe(false);
    expect(isFreeOf({ kind: 'quiz', courseId: 'design' })).toBe(false);
    let policy: ReturnType<typeof useFreeTierPolicy> | undefined;
    function Probe() {
      policy = useFreeTierPolicy();
      return null;
    }
    render(<Probe />);
    expect(policy?.enabled).toBe(true);
    expect(policy?.difficulties).toEqual(['Easy']);
    expect(policy?.courseIds).toEqual([]);
    expect(policy?.courseTitles).toEqual([]);
    expect(policy?.summary).toBe(
      'Open every problem, Python reference solution, lesson, topic checkpoint, and Memory Room free with an account, or explore Easy problems without signing in. Pro adds account sync, hosted runs, and AI coaching.',
    );
  });

  it('respects a problem explicitly marked Pro inside a free category', () => {
    expect(
      isFreeOf({ kind: 'problem', id: 'two-sum', courseId: 'arrays', difficulty: 'Easy' }),
    ).toBe(true);
    expect(
      isFreeOf({
        kind: 'problem',
        id: 'binary-search-recursive',
        courseId: 'arrays',
        difficulty: 'Easy',
        accessTier: 'pro',
      }),
    ).toBe(false);
  });
});
