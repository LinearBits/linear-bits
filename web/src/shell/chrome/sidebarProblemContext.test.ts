import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { buildCatalog } from '@/content/catalog';
import { getBrowseItemsForCategory, getCategoryById } from '@/content/browse';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';

const catalog = buildCatalogWithPacks({ keepAliasedItems: true });
import {
  browsePagerItems,
  categoryPagerItems,
  courseReadingItems,
  pagerItemsForItem,
} from '@/store/study/pagerItems';
import { resolveSidebarProblemContext } from './sidebarProblemContext';
import {
  clearGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { publishPlanScope, resetPlanRunningForTests } from '@/store/study/planRunSignal';

/**
 * Two browse categories (backtracking → course 'backtracking', graphs → course
 * 'graphs') that both shelve `shared`, plus rows around it, so the preference
 * between "the category you browsed" and "the item's own category" is real
 * rather than hoping the production catalog has a twice-shelved item.
 */
function twoShelfCatalog() {
  const problem = (id: string, title: string) => ({
    id,
    kind: 'problem' as const,
    title,
    pluginId: `plugin-${id}`,
  });
  return buildCatalog([
    {
      id: 'backtracking',
      title: 'Backtracking',
      topics: [
        {
          id: 'bt',
          title: 'BT',
          items: [problem('bt-1', 'Alpha'), problem('shared', 'Shared'), problem('bt-3', 'Zulu')],
        },
      ],
    },
    {
      id: 'graphs',
      title: 'Graphs',
      topics: [
        {
          id: 'gr',
          title: 'GR',
          items: [problem('gr-1', 'Bravo'), problem('shared', 'Shared'), problem('gr-3', 'Yankee')],
        },
      ],
    },
  ]);
}

describe('resolveSidebarProblemContext', () => {
  const sample = getBrowseItemsForCategory('backtracking', catalog)[0]!;

  it('lists the item’s browse category in the studio pager order', () => {
    const context = resolveSidebarProblemContext(sample.id, catalog);
    expect(context).not.toBeNull();
    expect(context!.categoryId).toBe('backtracking');
    expect(context!.trackId).toBe('algorithms');
    expect(context!.items.map((item) => item.id)).toEqual(
      categoryPagerItems('backtracking', catalog).map((item) => item.id),
    );
    expect(context!.items[context!.index]?.id).toBe(sample.id);
    expect(context!.trail).toEqual(['Algorithms', getCategoryById('backtracking')?.title]);
    // Neighbours are the rows beside it when no wider browse scope is active.
    expect(context!.prev).toBe(context!.items[context!.index - 1]);
    expect(context!.next).toBe(context!.items[context!.index + 1]);
  });

  it('prefers the category the learner browsed in when it holds the item', () => {
    const two = twoShelfCatalog();
    // Own category is whichever the browse index meets first…
    const own = resolveSidebarProblemContext('shared', two)!;
    expect(['backtracking', 'graphs']).toContain(own.categoryId);
    // …but the category they browsed wins when it holds the item.
    const viaGraphs = resolveSidebarProblemContext('shared', two, { categoryId: 'graphs' })!;
    expect(viaGraphs.categoryId).toBe('graphs');
    expect(viaGraphs.items.map((item) => item.id)).toEqual(['gr-1', 'shared', 'gr-3']);
    expect(viaGraphs.prev?.id).toBe('gr-1');
    expect(viaGraphs.next?.id).toBe('gr-3');
    const viaBacktracking = resolveSidebarProblemContext('shared', two, {
      categoryId: 'backtracking',
    })!;
    expect(viaBacktracking.categoryId).toBe('backtracking');
    expect(viaBacktracking.next?.id).toBe('bt-3');
    // A browse category that does not hold the item is ignored, not trusted.
    expect(resolveSidebarProblemContext('shared', two, { categoryId: 'arrays' })?.categoryId).toBe(
      own.categoryId,
    );
  });

  it('steps across categories when the learner browsed a whole course', () => {
    // Course-level browse: the studio pager walks every category in the
    // track, so at a category's last row "next" is the next category's first.
    const walk = browsePagerItems(catalog, 'algorithms', null)!;
    const rows = categoryPagerItems('backtracking', catalog);
    const last = rows[rows.length - 1]!;
    const context = resolveSidebarProblemContext(last.id, catalog, { trackId: 'algorithms' })!;
    expect(context.categoryId).toBe('backtracking');
    expect(context.items.map((item) => item.id)).toEqual(rows.map((item) => item.id));
    const walkIndex = walk.findIndex((item) => item.id === last.id);
    expect(walkIndex).toBeGreaterThanOrEqual(0);
    expect(context.next?.id).toBe(walk[walkIndex + 1]?.id);
    expect(context.prev?.id).toBe(walk[walkIndex - 1]?.id);
    // With a topic picked, the walk is the topic itself.
    const scoped = resolveSidebarProblemContext(last.id, catalog, {
      trackId: 'algorithms',
      categoryId: 'backtracking',
    })!;
    expect(scoped.next).toBeUndefined();
  });

  it('agrees with the studio pager when the browse scope does not hold the item', () => {
    // Browsed Arrays, opened a Backtracking problem from search: both pagers
    // walk Backtracking, neither the whole catalog.
    const rows = categoryPagerItems('backtracking', catalog);
    const mid = rows[1]!;
    const context = resolveSidebarProblemContext(mid.id, catalog, {
      trackId: 'data-structures',
      categoryId: 'arrays',
    })!;
    expect(context.categoryId).toBe('backtracking');
    const walk = pagerItemsForItem(catalog, mid.id, 'data-structures', 'arrays')!;
    expect(walk.map((item) => item.id)).toEqual(rows.map((item) => item.id));
    expect(context.prev?.id).toBe(rows[0]!.id);
    expect(context.next?.id).toBe(rows[2]!.id);
  });

  it('steps a lesson through its course run, not the folder it is filed under', () => {
    // A micro-coding lesson belongs to its course's forty-lesson run (what
    // LessonSurface and the studio pager both walk); the sidebar lists the
    // tight category around it but must step the same way ←/→ does.
    const lesson = catalog.items.find(
      (item) => item.kind === 'reading' && item.courseId === 'golang-tiny',
    )!;
    const run = courseReadingItems(catalog, lesson.id)!;
    expect(run.length).toBeGreaterThan(4);
    const context = resolveSidebarProblemContext(lesson.id, catalog)!;
    expect(context.items.length).toBeLessThan(run.length);
    const runIndex = run.findIndex((item) => item.id === lesson.id);
    expect(context.next?.id).toBe(run[runIndex + 1]?.id);
    // …and that is exactly the list the studio pager hands ←/→.
    expect(pagerItemsForItem(catalog, lesson.id, null, null)?.map((item) => item.id)).toEqual(
      run.map((item) => item.id),
    );
  });

  it('falls back to the catalog topic for an uncategorised item', () => {
    const lessons = buildCatalog([
      {
        id: 'course-x',
        title: 'Course X',
        topics: [
          {
            id: 'topic-x',
            title: 'Topic X',
            items: [
              { id: 'x-1', kind: 'reading', title: 'One' },
              { id: 'x-2', kind: 'reading', title: 'Two' },
              { id: 'x-3', kind: 'quiz', title: 'Check' },
            ],
          },
        ],
      },
    ]);
    const context = resolveSidebarProblemContext('x-2', lessons);
    expect(context).toEqual(
      expect.objectContaining({
        trackId: null,
        categoryId: null,
        trail: ['Course X', 'Topic X'],
        index: 1,
      }),
    );
    // The quiz cannot open from the list, so it is not a row.
    expect(context!.items.map((item) => item.id)).toEqual(['x-1', 'x-2']);
    expect(context!.prev?.id).toBe('x-1');
    expect(context!.next).toBeUndefined();
  });

  it('returns null for unknown items and catalog stubs without courses', () => {
    expect(resolveSidebarProblemContext('no-such-item', catalog)).toBeNull();
    expect(resolveSidebarProblemContext('', catalog)).toBeNull();
    const stub = { courses: [] } as unknown as typeof catalog;
    expect(resolveSidebarProblemContext(sample.id, stub)).toBeNull();
  });
});

describe('resolveSidebarProblemContext — practice sets', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createAppRuntime();
  });

  afterEach(() => {
    clearGalleryPagerSession(runtime);
    resetPlanRunningForTests(runtime);
  });

  it('lists the practice set and heads back to its plan', () => {
    recordGalleryPagerSession(
      {
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['gr-3', 'shared', 'bt-1'],
        filterDescription: 'Mixed review',
      },
      runtime,
    );
    const context = resolveSidebarProblemContext(
      'shared',
      twoShelfCatalog(),
      {
        categoryId: 'graphs',
      },
      runtime,
    );
    expect(context?.trail).toEqual(['Practice', 'Mixed review']);
    expect(context?.practicePlanId).toBe('plan-1');
    expect(context?.items.map((item) => item.id)).toEqual(['gr-3', 'shared', 'bt-1']);
    expect(context?.prev?.id).toBe('gr-3');
    expect(context?.next?.id).toBe('bt-1');
  });

  it('lists the whole set but steps past done problems under "Skip done"', () => {
    publishPlanScope(
      {
        planId: 'plan-1',
        title: 'Mixed review',
        itemIds: ['gr-3', 'shared', 'bt-1', 'gr-1'],
        completed: new Set(['bt-1']),
        running: false,
        runnerIndex: 0,
      },
      runtime,
    );
    recordGalleryPagerSession(
      {
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['gr-3', 'shared', 'bt-1', 'gr-1'],
        filterDescription: 'Mixed review',
        todoOnly: true,
      },
      runtime,
    );
    const context = resolveSidebarProblemContext('shared', twoShelfCatalog(), undefined, runtime);
    expect(context?.items).toHaveLength(4);
    expect(context?.next?.id).toBe('gr-1');
  });

  it('follows a running plan’s steps', () => {
    publishPlanScope(
      {
        planId: 'plan-2',
        title: 'Run plan',
        itemIds: ['bt-3', 'shared', 'gr-1'],
        completed: new Set(),
        running: true,
        runnerIndex: 1,
      },
      runtime,
    );
    const context = resolveSidebarProblemContext('shared', twoShelfCatalog(), undefined, runtime);
    expect(context?.trail).toEqual(['Practice', 'Run plan']);
    expect(context?.practicePlanId).toBe('plan-2');
    expect(context?.prev?.id).toBe('bt-3');
    expect(context?.next?.id).toBe('gr-1');
  });

  it('falls back to the category once the item is outside the set', () => {
    recordGalleryPagerSession(
      {
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['gr-3', 'bt-1'],
        filterDescription: 'Mixed review',
      },
      runtime,
    );
    const context = resolveSidebarProblemContext(
      'shared',
      twoShelfCatalog(),
      {
        categoryId: 'graphs',
      },
      runtime,
    );
    expect(context?.categoryId).toBe('graphs');
    expect(context?.practicePlanId).toBeUndefined();
  });
});
