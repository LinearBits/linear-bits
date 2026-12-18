import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  resetAppTabsClearOnQuitForTests,
  setClearTabsOnQuitPreference,
} from './appTabsClearOnQuitStore';
import {
  appTabsStore,
  closeOtherTabs,
  closeTab,
  closeTabs,
  closeTabsToRight,
  MAX_TABS,
  neighborTabAfterClose,
  neighborTabAfterCloseMany,
  reorderTabs,
  resetAppTabsForTests,
  setClearTabsOnQuit,
  setTabPinned,
  setTabTitle,
  touchUrl,
  type AppTab,
} from './appTabsStore';

const keys = (): string[] => appTabsStore.get().map((tab) => tab.key);
const titles = (): string[] => appTabsStore.get().map((tab) => tab.title);

/** Monotonic clock so LRU order in tests never depends on wall-clock resolution. */
let clock = 0;
const open = (url: string): void => touchUrl(url, ++clock);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clock = 0;
  // Exercise the durable localStorage path unless a case opts into clear-on-quit.
  resetAppTabsClearOnQuitForTests();
  setClearTabsOnQuitPreference(false);
  resetAppTabsForTests();
});

describe('touchUrl', () => {
  it('opens a tab per distinct destination, in visit order', () => {
    open('/learn');
    open('/learn/tech/kubernetes');
    open('/learn/studio?item=two-sum');
    expect(keys()).toEqual(['learn', 'tech:kubernetes', 'workspace:item:two-sum']);
  });

  it('reuses the tab that owns the destination and remembers the newer URL', () => {
    open('/learn/studio?item=two-sum&mode=learn');
    open('/learn/studio?item=two-sum&mode=run&tab=recall');
    expect(keys()).toEqual(['workspace:item:two-sum']);
    expect(appTabsStore.get()[0]?.url).toBe('/learn/studio?item=two-sum&mode=run&tab=recall');
  });

  it('keeps Library track and category navigation in one tab', () => {
    open('/learn/studio?page=gallery');
    setTabTitle('workspace:gallery', 'Library');
    setTabPinned('workspace:gallery', true);
    open('/learn/studio?page=gallery&track=algorithms&category=arrays');
    open('/learn/studio?page=gallery&track=algorithms&category=sorting');
    open('/learn/studio?page=gallery&track=interview-prep&category=strings');

    expect(appTabsStore.get()).toHaveLength(1);
    expect(appTabsStore.get()[0]?.url).toBe(
      '/learn/studio?page=gallery&track=interview-prep&category=strings',
    );

    open('/learn/studio?page=gallery');

    expect(appTabsStore.get()).toEqual([
      {
        key: 'workspace:gallery',
        url: '/learn/studio?page=gallery',
        title: 'Library',
        pinned: true,
        usedAt: 5,
      },
    ]);
  });

  it('keeps the Memory House on one tab while walking rooms', () => {
    open('/learn/memory/rooms');
    open('/learn/memory/rooms#p/two-sum');
    open('/learn/memory/rooms#p/valid-parens');
    expect(keys()).toEqual(['learn-memory:rooms']);
    expect(appTabsStore.get()[0]?.url).toBe('/learn/memory/rooms#p/valid-parens');
  });

  it('ignores a repeat visit to the destination already showing', () => {
    open('/learn');
    const before = appTabsStore.get();
    open('/learn');
    expect(appTabsStore.get()).toBe(before);
  });

  it('ignores surfaces that never get a tab', () => {
    open('/home');
    open('/about');
    open('/learn/mobile');
    open('/book/ahmed/intro-call');
    expect(keys()).toEqual([]);
  });

  it('persists across a reload', () => {
    open('/learn');
    open('/learn/tech/kubernetes');
    resetAppTabsForTests();
    expect(keys()).toEqual(['learn', 'tech:kubernetes']);
  });
});

describe('eviction', () => {
  const fill = (count: number): void => {
    for (let i = 0; i < count; i += 1) open(`/learn/tech/skill-${i}`);
  };

  it('drops the least recently used tab once the cap is reached', () => {
    fill(MAX_TABS);
    // Re-visit the oldest so a middle tab becomes the least recently used.
    open('/learn/tech/skill-0');
    open('/learn');
    const remaining = keys();
    expect(remaining).toHaveLength(MAX_TABS);
    expect(remaining).toContain('learn');
    expect(remaining).toContain('tech:skill-0');
    expect(remaining).not.toContain('tech:skill-1');
  });

  it('never evicts a pinned tab', () => {
    fill(MAX_TABS);
    setTabPinned('tech:skill-0', true);
    open('/learn');
    const remaining = keys();
    expect(remaining).toHaveLength(MAX_TABS);
    expect(remaining).toContain('tech:skill-0');
    expect(remaining).not.toContain('tech:skill-1');
  });

  it('runs over the cap rather than closing a pinned tab', () => {
    fill(MAX_TABS);
    for (const key of keys()) setTabPinned(key, true);
    open('/learn');
    expect(keys()).toHaveLength(MAX_TABS + 1);
  });
});

describe('closing', () => {
  beforeEach(() => {
    open('/learn');
    open('/learn/plans');
    open('/learn/tech/kubernetes');
    open('/interviews');
  });

  it('closes one tab', () => {
    closeTab('plans');
    expect(keys()).toEqual(['learn', 'tech:kubernetes', 'interviews']);
  });

  it('ignores an unknown key', () => {
    closeTab('nope');
    expect(keys()).toEqual(['learn', 'plans', 'tech:kubernetes', 'interviews']);
  });

  it('closes others but keeps pinned tabs', () => {
    setTabPinned('learn', true);
    closeOtherTabs('tech:kubernetes');
    expect(keys()).toEqual(['learn', 'tech:kubernetes']);
  });

  it('closes to the right but keeps pinned tabs', () => {
    setTabPinned('interviews', true);
    closeTabsToRight('learn');
    expect(keys()).toEqual(['learn', 'interviews']);
  });

  it('hands over to the tab on the right, else the one on the left', () => {
    const tabs = appTabsStore.get();
    expect(neighborTabAfterClose(tabs, 'plans')?.key).toBe('tech:kubernetes');
    expect(neighborTabAfterClose(tabs, 'interviews')?.key).toBe('tech:kubernetes');
    expect(neighborTabAfterClose([tabs[0] as AppTab], 'learn')).toBeNull();
    expect(neighborTabAfterClose(tabs, 'nope')).toBeNull();
  });

  it('closes several tabs at once but keeps pinned ones', () => {
    setTabPinned('plans', true);
    closeTabs(['learn', 'plans', 'tech:kubernetes']);
    expect(keys()).toEqual(['plans', 'interviews']);
  });

  it('skips closing keys when picking a survivor for a bulk close', () => {
    const tabs = appTabsStore.get();
    expect(
      neighborTabAfterCloseMany(tabs, new Set(['plans', 'tech:kubernetes']), 'plans')?.key,
    ).toBe('interviews');
    expect(
      neighborTabAfterCloseMany(
        tabs,
        new Set(['learn', 'plans', 'tech:kubernetes', 'interviews']),
        'plans',
      ),
    ).toBeNull();
  });
});

describe('reorderTabs', () => {
  beforeEach(() => {
    open('/learn');
    open('/learn/plans');
    open('/interviews');
  });

  it('applies a new order', () => {
    reorderTabs(['interviews', 'learn', 'plans']);
    expect(keys()).toEqual(['interviews', 'learn', 'plans']);
  });

  it('refuses an order that does not describe the same tabs', () => {
    reorderTabs(['interviews', 'learn']);
    reorderTabs(['interviews', 'learn', 'nope']);
    expect(keys()).toEqual(['learn', 'plans', 'interviews']);
  });
});

describe('titles', () => {
  it('starts from the URL and accepts a published title', () => {
    open('/learn/studio?item=two-sum');
    expect(titles()).toEqual(['Two Sum']);
    setTabTitle('workspace:item:two-sum', 'Two Sum · Hash Map');
    expect(titles()).toEqual(['Two Sum · Hash Map']);
  });

  it('leaves the strip untouched when the tab already has the title', () => {
    open('/learn/studio?item=two-sum');
    setTabTitle('workspace:item:two-sum', 'Two Sum · Hash Map');
    const before = appTabsStore.get();
    let notified = 0;
    const unsubscribe = appTabsStore.subscribe(() => {
      notified += 1;
    });
    setTabTitle('workspace:item:two-sum', 'Two Sum · Hash Map');
    setTabTitle('nope', 'Nope');
    unsubscribe();
    expect(notified).toBe(0);
    expect(appTabsStore.get()).toBe(before);
  });

  it('ignores blank titles and unknown tabs', () => {
    open('/learn');
    setTabTitle('learn', '   ');
    setTabTitle('nope', 'Nope');
    expect(titles()).toEqual(['My Learning Studio']);
    expect(keys()).toEqual(['learn']);
  });
});

describe('stored list validation', () => {
  const seed = (value: unknown): void => {
    localStorage.setItem(STORAGE_KEYS.APP_TABS, JSON.stringify(value));
    resetAppTabsForTests();
  };

  it('drops malformed entries, duplicates and untabbable URLs', () => {
    seed([
      { key: 'learn', url: '/learn', title: 'My Learning', pinned: false, usedAt: 1 },
      { key: 'learn', url: '/learn', title: 'Dupe', pinned: false, usedAt: 2 },
      { key: 'home', url: '/home', title: 'Home', pinned: false, usedAt: 3 },
      { url: '   ' },
      null,
      'nope',
    ]);
    expect(keys()).toEqual(['learn']);
  });

  it('re-derives the key from the URL so a stale schema self-heals', () => {
    seed([{ key: 'legacy-key', url: '/learn/tech/kubernetes', title: 'K8s', pinned: true }]);
    expect(appTabsStore.get()).toEqual([
      {
        key: 'tech:kubernetes',
        url: '/learn/tech/kubernetes',
        title: 'K8s',
        pinned: true,
        usedAt: 0,
      },
    ]);
  });

  it('coalesces stored Library browse tabs to the most recently used URL', () => {
    seed([
      {
        url: '/learn/studio?page=gallery',
        title: 'Library',
        pinned: true,
        usedAt: 2,
      },
      {
        url: '/learn/studio?page=gallery&track=algorithms&category=sorting',
        title: 'Library',
        pinned: false,
        usedAt: 5,
      },
    ]);

    expect(appTabsStore.get()).toEqual([
      {
        key: 'workspace:track:algorithms',
        url: '/learn/studio?page=gallery&track=algorithms&category=sorting',
        title: 'Library',
        pinned: true,
        usedAt: 5,
      },
    ]);
  });

  it('keeps the most recent tabs when a stored list is over the cap', () => {
    seed(
      Array.from({ length: MAX_TABS + 3 }, (_, i) => ({
        url: `/learn/tech/skill-${i}`,
        title: `Skill ${i}`,
        pinned: false,
        usedAt: i,
      })),
    );
    expect(keys()).toHaveLength(MAX_TABS);
    expect(keys()).toEqual(Array.from({ length: MAX_TABS }, (_, i) => `tech:skill-${i + 3}`));
    // Cap trim is rewritten so a reload cannot resurrect the dropped rows.
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_TABS) ?? '[]')).toHaveLength(MAX_TABS);
  });

  it('keeps most recently used tabs on load, not merely the strip tail', () => {
    seed(
      Array.from({ length: MAX_TABS + 2 }, (_, i) => ({
        url: `/learn/tech/skill-${i}`,
        title: `Skill ${i}`,
        pinned: false,
        // Oldest strip entries were touched last — those should survive.
        usedAt: MAX_TABS + 2 - i,
      })),
    );
    expect(keys()).toEqual(Array.from({ length: MAX_TABS }, (_, i) => `tech:skill-${i}`));
  });

  it('keeps pinned tabs on load even when the list is over the cap', () => {
    seed([
      {
        url: '/learn/tech/pinned',
        title: 'Pinned',
        pinned: true,
        usedAt: 0,
      },
      ...Array.from({ length: MAX_TABS + 1 }, (_, i) => ({
        url: `/learn/tech/skill-${i}`,
        title: `Skill ${i}`,
        pinned: false,
        usedAt: i + 1,
      })),
    ]);
    expect(keys()).toHaveLength(MAX_TABS);
    expect(keys()).toContain('tech:pinned');
    expect(keys()).not.toContain('tech:skill-0');
  });

  it('survives a corrupt payload', () => {
    localStorage.setItem(STORAGE_KEYS.APP_TABS, '{not json');
    resetAppTabsForTests();
    expect(keys()).toEqual([]);
  });

  it('strips guestToken from stored URLs so a restore never re-injects it', () => {
    seed([
      {
        url: '/learn/studio?item=two-sum&guestToken=secret-tok#room=ABC',
        title: 'Two Sum',
        pinned: false,
        usedAt: 1,
      },
    ]);
    expect(appTabsStore.get()).toEqual([
      {
        key: 'workspace:item:two-sum',
        url: '/learn/studio?item=two-sum#room=ABC',
        title: 'Two Sum',
        pinned: false,
        usedAt: 1,
      },
    ]);
  });
});

describe('clear tabs on quit', () => {
  it('defaults on and keeps the strip in sessionStorage only', () => {
    localStorage.clear();
    sessionStorage.clear();
    resetAppTabsClearOnQuitForTests();
    resetAppTabsForTests();

    open('/learn');
    open('/learn/tech/kubernetes');

    expect(keys()).toEqual(['learn', 'tech:kubernetes']);
    expect(sessionStorage.getItem(STORAGE_KEYS.APP_TABS)).toContain('tech:kubernetes');
    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();
  });

  it('ignores leftover durable tabs when clear-on-quit defaults on after upgrade', () => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(
      STORAGE_KEYS.APP_TABS,
      JSON.stringify([
        { url: '/learn/tech/kubernetes', title: 'K8s', pinned: false, usedAt: 1 },
        { url: '/learn', title: 'My Learning', pinned: false, usedAt: 2 },
      ]),
    );
    // No preference key → default true (session-scoped).
    resetAppTabsClearOnQuitForTests();
    resetAppTabsForTests();

    expect(keys()).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();
  });

  it('moves the strip between session and local when the preference flips', () => {
    open('/learn');
    open('/learn/tech/kubernetes');
    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toContain('tech:kubernetes');

    setClearTabsOnQuit(true);
    expect(sessionStorage.getItem(STORAGE_KEYS.APP_TABS)).toContain('tech:kubernetes');
    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();

    setClearTabsOnQuit(false);
    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toContain('tech:kubernetes');
    expect(sessionStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();
  });

  it('does not restore durable tabs after a quit when clear-on-quit is on', () => {
    setClearTabsOnQuit(true);
    open('/learn');
    open('/learn/tech/kubernetes');

    sessionStorage.clear();
    resetAppTabsForTests();

    expect(keys()).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();
  });

  it('keeps in-memory tabs across updates when a peer clears the durable key', () => {
    setClearTabsOnQuit(true);
    open('/learn');
    open('/learn/tech/kubernetes');

    // Peer removed localStorage APP_TABS (or our own writeTabsRaw did). Session
    // reload on update must not replace memory with an empty durable read.
    localStorage.removeItem(STORAGE_KEYS.APP_TABS);
    open('/learn/tech/docker');

    expect(keys()).toEqual(['learn', 'tech:kubernetes', 'tech:docker']);
  });
});
