import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import {
  clearGalleryPagerSession,
  getActiveGalleryPagerItems,
  subscribeGalleryPagerSession,
  readGalleryPagerSession,
  recordGalleryPagerSession,
  syncGallerySessionItemStep,
} from './galleryPagerSession';
import { readLibraryViewState } from './studioGalleryPrefs';

const sampleCatalog = {
  getItem: (id: string) => ({
    id,
    title: `Title for ${id}`,
    kind: 'problem' as const,
    pluginId: id,
  }),
} as never;

describe('galleryPagerSession', () => {
  beforeEach(() => {
    clearGalleryPagerSession();
  });

  it('records and reads active gallery sequence', () => {
    recordGalleryPagerSession({
      itemIds: ['prob-1', 'prob-2', 'prob-3'],
      filterDescription: 'Easy · Arrays',
      scope: 'data-structures/arrays',
    });

    const session = readGalleryPagerSession();
    expect(session).not.toBeNull();
    expect(session?.itemIds).toEqual(['prob-1', 'prob-2', 'prob-3']);
    expect(session?.filterDescription).toBe('Easy · Arrays');
    expect(session?.scope).toBe('data-structures/arrays');
  });

  it('resolves active items when the queried problem is part of the session', () => {
    recordGalleryPagerSession({
      itemIds: ['prob-1', 'prob-2', 'prob-3'],
      filterDescription: 'Medium',
    });

    const items = getActiveGalleryPagerItems(sampleCatalog, 'prob-2');
    expect(items).toHaveLength(3);
    expect(items?.map((item) => item.id)).toEqual(['prob-1', 'prob-2', 'prob-3']);
  });

  it('returns undefined if the problem is not in the session', () => {
    recordGalleryPagerSession({
      itemIds: ['prob-1', 'prob-2'],
    });

    const items = getActiveGalleryPagerItems(sampleCatalog, 'unrelated-problem');
    expect(items).toBeUndefined();
  });

  it('syncs library progress and page on item stepping', () => {
    const ids = Array.from({ length: 65 }, (_, i) => `item-${i + 1}`);
    recordGalleryPagerSession({ itemIds: ids });

    // Step to item 55 (index 54, which sits on page 1 of 50-sized pages)
    syncGallerySessionItemStep('item-55');

    const viewState = readLibraryViewState();
    expect(viewState.lastOpenedId).toBe('item-55');
    expect(viewState.page).toBe(1);
  });

  it('keeps a practice set apart from the library', () => {
    const ids = Array.from({ length: 65 }, (_, i) => `item-${i + 1}`);
    recordGalleryPagerSession({ itemIds: ids });
    syncGallerySessionItemStep('item-3');
    const before = readLibraryViewState();

    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: ['item-60', 'item-2'],
      filterDescription: 'Graphs week',
      shuffled: true,
      todoOnly: true,
    });
    // A practice step must not move the library's page or last-opened row.
    syncGallerySessionItemStep('item-60');
    expect(readLibraryViewState().lastOpenedId).toBe(before.lastOpenedId);
    expect(readLibraryViewState().page).toBe(before.page);

    const session = readGalleryPagerSession();
    expect(session).toMatchObject({
      source: 'practice',
      planId: 'plan-1',
      shuffled: true,
      todoOnly: true,
      itemIds: ['item-60', 'item-2'],
    });
  });

  it('notifies subscribers on change, not on an identical re-record', () => {
    const runtime = createAppRuntime();
    let calls = 0;
    const unsubscribe = subscribeGalleryPagerSession(() => {
      calls += 1;
    }, runtime);
    recordGalleryPagerSession({ itemIds: ['a', 'b'] }, runtime);
    recordGalleryPagerSession({ itemIds: ['a', 'b'] }, runtime);
    expect(calls).toBe(1);
    recordGalleryPagerSession({ itemIds: ['a', 'b'], source: 'practice', planId: 'p' }, runtime);
    expect(calls).toBe(2);
    clearGalleryPagerSession(runtime);
    clearGalleryPagerSession(runtime);
    expect(calls).toBe(3);
    unsubscribe();
  });
});
