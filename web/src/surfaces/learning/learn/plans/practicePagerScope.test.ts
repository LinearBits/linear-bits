import { beforeEach, describe, expect, it } from 'vitest';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import {
  clearGalleryPagerSession,
  readGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import {
  practiceSessionFor,
  recordPracticePagerScope,
  refreshPracticePagerScope,
  setPracticeShuffled,
  setPracticeTodoOnly,
  shufflePracticeOrder,
} from './practicePagerScope';

const PLAN = { planId: 'plan-1', title: 'Graphs week', itemIds: ['a', 'b', 'c', 'd'] };

/** Deterministic stand-in for Math.random. */
function seeded(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length]!;
}

describe('practicePagerScope', () => {
  beforeEach(() => clearGalleryPagerSession());

  it('records a plan as a practice session that replaces the library list', () => {
    recordGalleryPagerSession({ itemIds: ['a', 'x', 'y'] });
    recordPracticePagerScope(PLAN);
    expect(readGalleryPagerSession()).toMatchObject({
      source: 'practice',
      planId: 'plan-1',
      itemIds: ['a', 'b', 'c', 'd'],
      filterDescription: 'Graphs week',
    });
    expect(practiceSessionFor('plan-1')).not.toBeNull();
    expect(practiceSessionFor('plan-2')).toBeNull();
  });

  it('shuffles a copy with every member kept', () => {
    const order = shufflePracticeOrder(PLAN.itemIds, seeded([0.1, 0.9, 0.4]));
    expect(order).not.toEqual(PLAN.itemIds);
    expect([...order].sort()).toEqual(PLAN.itemIds);
    expect(PLAN.itemIds).toEqual(['a', 'b', 'c', 'd']);
  });

  it('keeps a shuffled order and "Skip done" when the same set reopens', () => {
    recordPracticePagerScope({ ...PLAN, itemIds: ['c', 'a', 'd', 'b'], shuffled: true });
    setPracticeTodoOnly(true);
    refreshPracticePagerScope(PLAN);
    expect(readGalleryPagerSession()).toMatchObject({
      itemIds: ['c', 'a', 'd', 'b'],
      shuffled: true,
      todoOnly: true,
    });
  });

  it('starts an edited plan over in its own order but keeps "Skip done"', () => {
    recordPracticePagerScope({ ...PLAN, itemIds: ['c', 'a', 'd', 'b'], shuffled: true });
    setPracticeTodoOnly(true);
    refreshPracticePagerScope({ ...PLAN, itemIds: ['a', 'b', 'c', 'd', 'e'] });
    const session = readGalleryPagerSession();
    expect(session?.itemIds).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(session?.shuffled).toBeUndefined();
    expect(session?.todoOnly).toBe(true);
  });

  it('shuffles the active set and puts it back in plan order', () => {
    recordPracticePagerScope(PLAN);
    setPracticeShuffled(true, PLAN.itemIds, seeded([0.1, 0.9, 0.4]));
    const shuffled = readGalleryPagerSession();
    expect(shuffled?.shuffled).toBe(true);
    expect([...(shuffled?.itemIds ?? [])].sort()).toEqual(PLAN.itemIds);
    setPracticeShuffled(false, PLAN.itemIds);
    expect(readGalleryPagerSession()).toMatchObject({ itemIds: PLAN.itemIds });
    expect(readGalleryPagerSession()?.shuffled).toBeUndefined();
  });

  it('leaves a library session alone', () => {
    recordGalleryPagerSession({ itemIds: ['a', 'b'] });
    setPracticeTodoOnly(true);
    setPracticeShuffled(true, ['a', 'b']);
    expect(readGalleryPagerSession()).toMatchObject({ source: 'library', itemIds: ['a', 'b'] });
    expect(readGalleryPagerSession()?.todoOnly).toBeUndefined();
  });

  it('stores catalog ids so an aliased plan step still matches the open problem', () => {
    setLiveCatalog({
      getItem: (id: string) =>
        id === 'legacy-b' || id === 'b' ? { id: 'b' } : id === 'a' ? { id: 'a' } : undefined,
    } as never);
    recordPracticePagerScope({ ...PLAN, itemIds: ['a', 'legacy-b', 'b'] });
    expect(readGalleryPagerSession()?.itemIds).toEqual(['a', 'b']);
    resetLiveCatalogForTests();
  });

  it('walks a reordered plan in its new order unless the pass is shuffled', () => {
    recordPracticePagerScope({ ...PLAN, itemIds: ['a', 'b', 'c'] });
    refreshPracticePagerScope({ ...PLAN, itemIds: ['b', 'a', 'c'] });
    expect(readGalleryPagerSession()?.itemIds).toEqual(['b', 'a', 'c']);
  });

  it('turns "Skip done" off when asked, even for the same set', () => {
    recordPracticePagerScope({ ...PLAN, todoOnly: true });
    refreshPracticePagerScope({ ...PLAN, todoOnly: false });
    expect(readGalleryPagerSession()?.todoOnly).toBeUndefined();
  });

  it('keeps the set when un-shuffling with no plan order left', () => {
    recordPracticePagerScope({ ...PLAN, itemIds: ['c', 'a', 'd', 'b'], shuffled: true });
    setPracticeShuffled(false, []);
    expect(readGalleryPagerSession()).toMatchObject({ itemIds: ['c', 'a', 'd', 'b'] });
  });
});
