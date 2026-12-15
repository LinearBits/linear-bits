import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@/content/catalog';
import { getItemsForCategory } from '@/content/browse';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import type { AppTab } from './appTabsStore';
import {
  GROUP_DRAG_PREFIX,
  collapsedGroupContaining,
  dragIdsOf,
  flattenSegments,
  groupTabs,
  tabGroupColor,
  tabGroupForUrl,
  tabKeyOrderFromDragIds,
  tabOutsideGroup,
  visibleTabsOf,
} from './tabGroup';

const arrayItems = getItemsForCategory('arrays', authoringCatalog).slice(0, 2);
const stringItems = getItemsForCategory('strings', authoringCatalog).slice(0, 2);

function studioTab(itemId: string): AppTab {
  return {
    key: `workspace:item:${itemId}`,
    url: `/learn/studio?item=${itemId}`,
    title: itemId,
    pinned: false,
    usedAt: 0,
  };
}

function pageTab(key: string, url: string): AppTab {
  return { key, url, title: key, pinned: false, usedAt: 0 };
}

const none = new Set<string>();

describe('tabGroupForUrl', () => {
  it('puts a studio item in its browse category', () => {
    const item = arrayItems[0];
    expect(item).toBeDefined();
    expect(tabGroupForUrl(`/learn/studio?item=${item!.id}`, authoringCatalog)).toEqual({
      id: 'arrays',
      title: 'Arrays',
    });
  });

  it('puts a map tab in the same group as that category’s items', () => {
    expect(tabGroupForUrl('/learn/map/arrays', authoringCatalog)).toEqual({
      id: 'arrays',
      title: 'Arrays',
    });
  });

  it('falls back to the catalog course for items and maps outside the browse taxonomy', () => {
    const catalog = buildCatalog([
      {
        id: 'made-up-course',
        title: 'Made Up Course',
        topics: [
          {
            id: 'made-up-topic',
            title: 'Made Up Topic',
            items: [{ id: 'made-up-lesson', kind: 'reading', title: 'Lesson' }],
          },
        ],
      },
    ]);

    expect(tabGroupForUrl('/learn/studio?item=made-up-lesson', catalog)).toEqual({
      id: 'made-up-course',
      title: 'Made Up Course',
    });
    expect(tabGroupForUrl('/learn/map/made-up-course', catalog)).toEqual({
      id: 'made-up-course',
      title: 'Made Up Course',
    });
  });

  it('leaves ordinary pages ungrouped', () => {
    expect(tabGroupForUrl('/learn', authoringCatalog)).toBeNull();
    expect(tabGroupForUrl('/learn/plans', authoringCatalog)).toBeNull();
    expect(tabGroupForUrl('/learn/map', authoringCatalog)).toBeNull();
    expect(tabGroupForUrl('/learn/tech/kubernetes', authoringCatalog)).toBeNull();
  });

  it('keeps one colour per group id', () => {
    expect(tabGroupColor('arrays')).toBe(tabGroupColor('arrays'));
    expect(tabGroupColor('arrays')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('groupTabs', () => {
  it('gathers a category into one run at its first member’s slot', () => {
    const tabs = [
      pageTab('learn', '/learn'),
      studioTab(arrayItems[0]!.id),
      pageTab('plans', '/learn/plans'),
      studioTab(arrayItems[1]!.id),
    ];

    const segments = groupTabs(tabs, authoringCatalog, none);
    expect(segments.map((s) => (s.type === 'group' ? `group:${s.id}` : s.tab.key))).toEqual([
      'learn',
      'group:arrays',
      'plans',
    ]);
    const group = segments[1];
    expect(group?.type === 'group' && group.tabs.map((tab) => tab.key)).toEqual([
      tabs[1]!.key,
      tabs[3]!.key,
    ]);
  });

  it('leaves a lone category tab on its own', () => {
    const tabs = [pageTab('learn', '/learn'), studioTab(arrayItems[0]!.id)];
    expect(groupTabs(tabs, authoringCatalog, none).every((s) => s.type === 'tab')).toBe(true);
  });

  it('marks the groups the learner collapsed and hides their tabs', () => {
    const tabs = [
      pageTab('learn', '/learn'),
      studioTab(arrayItems[0]!.id),
      studioTab(arrayItems[1]!.id),
    ];

    const segments = groupTabs(tabs, authoringCatalog, new Set(['arrays']));
    const group = segments[1];
    expect(group?.type === 'group' && group.collapsed).toBe(true);
    expect(visibleTabsOf(segments).map((tab) => tab.key)).toEqual(['learn']);
    expect(collapsedGroupContaining(segments, tabs[1]!.key)?.id).toBe('arrays');
    expect(collapsedGroupContaining(segments, 'learn')).toBeUndefined();
  });
});

describe('drag ids', () => {
  const tabs = [
    pageTab('learn', '/learn'),
    studioTab(arrayItems[0]!.id),
    studioTab(arrayItems[1]!.id),
    studioTab(stringItems[0]!.id),
    studioTab(stringItems[1]!.id),
  ];

  it('drags an expanded group by its tabs and a collapsed one by its chip', () => {
    const expanded = groupTabs(tabs, authoringCatalog, none);
    expect(dragIdsOf(expanded)).toEqual([
      'learn',
      tabs[1]!.key,
      tabs[2]!.key,
      tabs[3]!.key,
      tabs[4]!.key,
    ]);

    const collapsed = groupTabs(tabs, authoringCatalog, new Set(['arrays']));
    expect(dragIdsOf(collapsed)).toEqual([
      'learn',
      `${GROUP_DRAG_PREFIX}arrays`,
      tabs[3]!.key,
      tabs[4]!.key,
    ]);
  });

  it('expands a reordered chip back into the tabs it stands for', () => {
    const segments = groupTabs(tabs, authoringCatalog, new Set(['arrays']));
    const moved = [`${GROUP_DRAG_PREFIX}arrays`, 'learn', tabs[3]!.key, tabs[4]!.key];

    expect(tabKeyOrderFromDragIds(moved, segments)).toEqual([
      tabs[1]!.key,
      tabs[2]!.key,
      'learn',
      tabs[3]!.key,
      tabs[4]!.key,
    ]);
  });

  it('hands the page to the tab left of the group, else the one to its right', () => {
    const segments = groupTabs(tabs, authoringCatalog, none);
    // [learn][arrays…][strings…] — collapsing arrays prefers learn on the left.
    expect(tabOutsideGroup(segments, 'arrays')?.key).toBe('learn');
    // Collapsing strings prefers the arrays tab on its left.
    expect(tabOutsideGroup(segments, 'strings')?.key).toBe(tabs[2]!.key);
    expect(
      tabOutsideGroup(groupTabs(tabs.slice(1, 3), authoringCatalog, none), 'arrays'),
    ).toBeNull();
  });

  it('uses the strip’s left neighbour even when the store is still interleaved', () => {
    // Open order: Learning → Arrays A → Plans → Arrays B. The strip clusters
    // Arrays together, so collapsing hands the page to Learning (left of the
    // run), not to Plans (still next to A in the store).
    const interleaved = [
      pageTab('learn', '/learn'),
      studioTab(arrayItems[0]!.id),
      pageTab('plans', '/learn/plans'),
      studioTab(arrayItems[1]!.id),
    ];
    const segments = groupTabs(interleaved, authoringCatalog, none);
    expect(flattenSegments(segments).map((tab) => tab.key)).toEqual([
      'learn',
      interleaved[1]!.key,
      interleaved[3]!.key,
      'plans',
    ]);
    expect(tabOutsideGroup(segments, 'arrays')?.key).toBe('learn');
  });
});
