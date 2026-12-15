import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  appTabGroupsStore,
  pruneCollapsedGroups,
  resetAppTabGroupsForTests,
  setGroupCollapsed,
} from './appTabGroupsStore';

beforeEach(() => {
  localStorage.clear();
  resetAppTabGroupsForTests();
});

describe('appTabGroupsStore', () => {
  it('records which groups are collapsed', () => {
    setGroupCollapsed('arrays', true);
    setGroupCollapsed('strings', true);
    expect(appTabGroupsStore.get()).toEqual(['arrays', 'strings']);
    setGroupCollapsed('arrays', false);
    expect(appTabGroupsStore.get()).toEqual(['strings']);
  });

  it('leaves the list unchanged when the collapse state is already set', () => {
    setGroupCollapsed('arrays', true);
    setGroupCollapsed('arrays', true);
    expect(appTabGroupsStore.get()).toEqual(['arrays']);
  });

  it('reloads collapsed ids from storage', () => {
    localStorage.setItem(
      STORAGE_KEYS.APP_TAB_GROUP_UI,
      JSON.stringify({ collapsedIds: ['arrays', 'arrays', '  strings  ', 3, ''] }),
    );
    resetAppTabGroupsForTests();
    expect(appTabGroupsStore.get()).toEqual(['arrays', 'strings']);
  });

  it('drops collapse state for groups that are no longer live', () => {
    setGroupCollapsed('arrays', true);
    setGroupCollapsed('strings', true);
    pruneCollapsedGroups(new Set(['arrays']));
    expect(appTabGroupsStore.get()).toEqual(['arrays']);
  });
});
