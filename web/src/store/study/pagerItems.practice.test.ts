import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  clearGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { publishPlanScope, resetPlanRunningForTests } from '@/store/study/planRunSignal';
import { pagerScopeSourceForItem, practiceSkipsDone, practiceWalkIds } from './pagerItems';

const PLAN = {
  planId: 'plan-1',
  title: 'Graphs week',
  itemIds: ['a', 'b', 'c'],
  completed: new Set(['a', 'c']),
  running: false,
  runnerIndex: 0,
};

let runtime: AppRuntime;

describe('practice walk ids', () => {
  beforeEach(() => {
    runtime = createAppRuntime();
  });

  afterEach(() => {
    clearGalleryPagerSession(runtime);
    resetPlanRunningForTests(runtime);
  });

  it('is null outside a practice set', () => {
    recordGalleryPagerSession({ itemIds: ['a', 'b'] }, runtime);
    expect(practiceWalkIds('a', runtime)).toBeNull();
  });

  it('skips done rooms but keeps the open one once the plan is loaded', () => {
    recordGalleryPagerSession(
      {
        source: 'practice',
        planId: 'plan-1',
        itemIds: ['a', 'b', 'c'],
        todoOnly: true,
      },
      runtime,
    );
    expect(practiceSkipsDone(runtime)).toBe(false);
    expect(practiceWalkIds('a', runtime)).toEqual(['a', 'b', 'c']);

    publishPlanScope(PLAN, runtime);
    expect(practiceSkipsDone(runtime)).toBe(true);
    expect(practiceWalkIds('a', runtime)).toEqual(['a', 'b']);
    expect(practiceWalkIds('b', runtime)).toEqual(['b']);
  });

  it('names a running plan as the scope ahead of a picked list', () => {
    recordGalleryPagerSession(
      { source: 'practice', planId: 'plan-1', itemIds: ['a', 'b'] },
      runtime,
    );
    expect(pagerScopeSourceForItem('a', runtime)).toBe('practice');
    publishPlanScope({ ...PLAN, running: true }, runtime);
    expect(pagerScopeSourceForItem('a', runtime)).toBe('run');
    expect(pagerScopeSourceForItem('z', runtime)).toBeNull();
  });
});
