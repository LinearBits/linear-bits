import { afterEach, describe, expect, it } from 'vitest';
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

describe('practice walk ids', () => {
  afterEach(() => {
    clearGalleryPagerSession();
    resetPlanRunningForTests();
  });

  it('is null outside a practice set', () => {
    recordGalleryPagerSession({ itemIds: ['a', 'b'] });
    expect(practiceWalkIds('a')).toBeNull();
  });

  it('skips done rooms but keeps the open one once the plan is loaded', () => {
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: ['a', 'b', 'c'],
      todoOnly: true,
    });
    expect(practiceSkipsDone()).toBe(false);
    expect(practiceWalkIds('a')).toEqual(['a', 'b', 'c']);

    publishPlanScope(PLAN);
    expect(practiceSkipsDone()).toBe(true);
    expect(practiceWalkIds('a')).toEqual(['a', 'b']);
    expect(practiceWalkIds('b')).toEqual(['b']);
  });

  it('names a running plan as the scope ahead of a picked list', () => {
    recordGalleryPagerSession({ source: 'practice', planId: 'plan-1', itemIds: ['a', 'b'] });
    expect(pagerScopeSourceForItem('a')).toBe('practice');
    publishPlanScope({ ...PLAN, running: true });
    expect(pagerScopeSourceForItem('a')).toBe('run');
    expect(pagerScopeSourceForItem('z')).toBeNull();
  });
});
