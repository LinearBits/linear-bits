// @vitest-environment happy-dom

import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { CourseTree } from './CourseTree';

// Past VIRTUALIZE_PROBLEMS_AT (12) the rows render inside the virtualizer's
// sizing/offset wrappers instead of directly under the <ul>.
const items = vi.hoisted(() => {
  const all = Array.from({ length: 44 }, (_, index) => ({
    id: `problem-${index + 1}`,
    kind: 'problem',
    title: `Problem ${index + 1}`,
    pluginId: `problem-${index + 1}`,
    tags: [],
    courseId: 'arrays',
    topicId: 'basics',
    status: 'active',
    prereqs: [],
  }));
  return { all } as unknown as { all: Item[] };
});

vi.mock('@/content/taxonomy', () => {
  const tracks = [{ id: 'algos', title: 'Algorithms' }];
  return {
    useContentTracks: () => tracks,
    getCategoriesForTrack: () => [{ id: 'arrays', title: 'Arrays' }],
  };
});

vi.mock('@/content/browse', () => ({
  getBrowseItemsForCategory: () => items.all,
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  catalog: {
    items: items.all,
    getItem: (id: string) => items.all.find((it) => it.id === id),
  },
}));

vi.mock('@/store/study', () => ({
  useLearningStateResolver: () => () => ({ mastered: false }),
}));

vi.mock('@/store/persistence', () => ({
  readStorageJson: <T,>(_key: string, fallback: T) => fallback,
  writeStorageJson: vi.fn(),
}));

// Also a spy: ProblemList hoists this hook for the same reason as the free-tier one.
const verdictHookSpy = vi.hoisted(() => vi.fn(() => () => ({ locked: false })));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => verdictHookSpy(),
}));

// A spy, not a plain stub: the point of this mock is to COUNT calls.
const freeTierHighlightSpy = vi.hoisted(() =>
  vi.fn(() => ({
    enabled: false,
    showBadges: false,
    difficulties: [],
    courseIds: [],
    courseTitles: [],
    isFree: () => false,
    summary: '',
  })),
);
vi.mock('@/surfaces/learning/learn/premium/freeTier', () => ({
  useFreeTierHighlight: () => freeTierHighlightSpy(),
}));

describe('CourseTree virtualized problems', () => {
  // happy-dom lays nothing out, so the virtualizer would measure a 0px scroll
  // box (its clientHeight) and render no rows at all.
  let sizes: { mockRestore: () => void }[] = [];
  beforeEach(() => {
    sizes = [
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(320),
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(320),
    ];
  });

  afterEach(() => {
    for (const size of sizes) size.mockRestore();
  });

  it('keeps list semantics through the virtualizer wrappers', () => {
    const { container } = render(
      <CourseTree initialOpen={{ trackId: 'algos', categoryId: 'arrays' }} onProblem={vi.fn()} />,
    );

    const list = container.querySelector('ul.course-tree__problems');
    expect(list).toBeTruthy();
    // Both wrappers drop out of the a11y tree, so each row is announced once —
    // by its <li>, which reports its position in the full (unrendered) list.
    const rows = list!.querySelectorAll(
      ':scope > [role="presentation"] > [role="presentation"] > li.course-tree__problem',
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]?.getAttribute('aria-posinset')).toBe('1');
    expect(rows[0]?.getAttribute('aria-setsize')).toBe(String(items.all.length));
    // No wrapper may claim listitem itself: that would announce every row twice.
    expect(list!.querySelectorAll('[role="listitem"]').length).toBe(0);
  });

  it('calls useFreeTierHighlight a bounded number of times, not once per row', () => {
    // useFreeTierHighlight chains useFreeSetConfig + usePremiumFeature (four-
    // plus context reads) and its own useMemo — hoisted to ProblemList and
    // passed down as a prop, matching the pattern CategoryGrid/MobileBrowse
    // already use. It still legitimately fires a couple of times as
    // ProblemList's own render settles (the virtualizer re-renders once it
    // measures the real scroll container) — that is normal React behaviour,
    // not the regression this guards against. The bug this catches is the
    // count scaling with the 44-row list; a per-row call would blow well past
    // any reasonable bound for a single list's settling renders.
    freeTierHighlightSpy.mockClear();
    render(
      <CourseTree initialOpen={{ trackId: 'algos', categoryId: 'arrays' }} onProblem={vi.fn()} />,
    );
    expect(freeTierHighlightSpy.mock.calls.length).toBeLessThan(10);
    expect(freeTierHighlightSpy.mock.calls.length).toBeLessThan(items.all.length);
  });

  it('calls useCatalogItemVerdict once per list, not once per row', () => {
    verdictHookSpy.mockClear();
    render(
      <CourseTree initialOpen={{ trackId: 'algos', categoryId: 'arrays' }} onProblem={vi.fn()} />,
    );
    const rows = document.querySelectorAll('li.course-tree__problem');
    expect(rows.length).toBeGreaterThan(1);
    // Same settling allowance as above; the regression is a count scaling with rows.
    expect(verdictHookSpy.mock.calls.length).toBeLessThan(10);
    expect(verdictHookSpy.mock.calls.length).toBeLessThan(rows.length);
  });
});
