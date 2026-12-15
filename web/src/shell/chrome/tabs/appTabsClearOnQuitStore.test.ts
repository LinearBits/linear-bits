import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  appTabsClearOnQuitStore,
  isClearTabsOnQuit,
  resetAppTabsClearOnQuitForTests,
  setClearTabsOnQuitPreference,
} from './appTabsClearOnQuitStore';

beforeEach(() => {
  localStorage.clear();
  resetAppTabsClearOnQuitForTests();
});

describe('appTabsClearOnQuitStore', () => {
  it('defaults to clearing tabs on quit', () => {
    expect(isClearTabsOnQuit()).toBe(true);
  });

  it('persists the preference', () => {
    setClearTabsOnQuitPreference(false);
    expect(appTabsClearOnQuitStore.get()).toBe(false);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_TABS_CLEAR_ON_QUIT) ?? '{}')).toEqual({
      enabled: false,
    });

    resetAppTabsClearOnQuitForTests();
    expect(isClearTabsOnQuit()).toBe(false);
  });
});
