/**
 * Category groups for the tab strip.
 *
 * Open tabs that belong to the same browse category (or, for curriculum courses
 * outside the taxonomy, the same catalog course) are clustered into one
 * collapsible run, the way Chrome renders a tab group. Grouping is derived from
 * the URL and the catalog on every render, so nothing new is persisted on the
 * tab itself — only which groups the learner collapsed.
 */
import type { Catalog } from '@/content/catalog';
import { categoryIdForItem } from '@/content/browse';
import { getCategoryById } from '@/content/taxonomy';
import type { AppTab } from './appTabsStore';
import { tabItemIdForUrl, tabKeyForUrl } from './tabIdentity';

export interface TabGroupRef {
  id: string;
  title: string;
}

export interface TabGroupSegment {
  type: 'group';
  id: string;
  title: string;
  color: string;
  tabs: AppTab[];
  collapsed: boolean;
}

interface SingleTabSegment {
  type: 'tab';
  tab: AppTab;
}

export type TabSegment = TabGroupSegment | SingleTabSegment;

/**
 * A group of one is a label wrapped around a tab that already had a label, so
 * a category only earns a group once a second tab from it is open.
 */
const MIN_GROUP_TABS = 2;

/** Sortable id for a collapsed group, which drags as a single block. */
export const GROUP_DRAG_PREFIX = 'group:';

/** Hues far enough apart to tell two adjacent groups apart at chip size. */
const GROUP_COLORS = [
  '#0ea5e9',
  '#14b8a6',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#84cc16',
  '#f97316',
] as const;

/** Stable per-id colour: the same category keeps its hue across sessions. */
export function tabGroupColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return GROUP_COLORS[hash % GROUP_COLORS.length] as string;
}

const COURSE_KEY_PREFIX = 'course:';

/** Which group a tab belongs to, or null when it stands on its own. */
export function tabGroupForUrl(url: string, catalog: Catalog): TabGroupRef | null {
  const itemId = tabItemIdForUrl(url);
  if (itemId) {
    const categoryId = categoryIdForItem(itemId, catalog);
    const category = categoryId ? getCategoryById(categoryId) : undefined;
    if (categoryId && category) return { id: categoryId, title: category.title };
    // Curriculum courses that sit outside the browse taxonomy (Go Tiny, pattern
    // quests) still share a catalog course, which is the name learners know.
    const course = catalog.breadcrumb(itemId).course;
    return course ? { id: course.id, title: course.title } : null;
  }
  // A map tab (`/learn/map/arrays`) belongs with that category's open items.
  const key = tabKeyForUrl(url);
  if (!key?.startsWith(COURSE_KEY_PREFIX)) return null;
  const id = key.slice(COURSE_KEY_PREFIX.length);
  if (!id) return null;
  const category = getCategoryById(id);
  if (category) return { id, title: category.title };
  // Curriculum maps outside the browse taxonomy still share a catalog course.
  const course = catalog.getCourse(id);
  return course ? { id: course.id, title: course.title } : null;
}

/**
 * Lay the flat tab list out as groups and loose tabs. A group takes the slot of
 * its first member and gathers the rest, so the run is always contiguous no
 * matter how the underlying list is ordered.
 */
export function groupTabs(
  tabs: readonly AppTab[],
  catalog: Catalog,
  collapsedIds: ReadonlySet<string>,
): TabSegment[] {
  const refs = new Map<string, TabGroupRef>();
  const members = new Map<string, AppTab[]>();
  for (const tab of tabs) {
    const ref = tabGroupForUrl(tab.url, catalog);
    if (!ref) continue;
    refs.set(tab.key, ref);
    const existing = members.get(ref.id);
    if (existing) existing.push(tab);
    else members.set(ref.id, [tab]);
  }

  const segments: TabSegment[] = [];
  const emitted = new Set<string>();
  for (const tab of tabs) {
    const ref = refs.get(tab.key);
    const group = ref ? members.get(ref.id) : undefined;
    if (!ref || !group || group.length < MIN_GROUP_TABS) {
      segments.push({ type: 'tab', tab });
      continue;
    }
    if (emitted.has(ref.id)) continue;
    emitted.add(ref.id);
    segments.push({
      type: 'group',
      id: ref.id,
      title: ref.title,
      color: tabGroupColor(ref.id),
      tabs: group,
      collapsed: collapsedIds.has(ref.id),
    });
  }
  return segments;
}

/**
 * Strip order including members of collapsed groups. Close/activate neighbours
 * and “close to the right” have to walk this, not the raw store — groupTabs
 * clusters members into one run even when the store still has them interleaved.
 */
export function flattenSegments(segments: readonly TabSegment[]): AppTab[] {
  const out: AppTab[] = [];
  for (const segment of segments) {
    if (segment.type === 'tab') out.push(segment.tab);
    else out.push(...segment.tabs);
  }
  return out;
}

/** Tabs the strip actually renders; a collapsed group contributes none. */
export function visibleTabsOf(segments: readonly TabSegment[]): AppTab[] {
  const out: AppTab[] = [];
  for (const segment of segments) {
    if (segment.type === 'tab') out.push(segment.tab);
    else if (!segment.collapsed) out.push(...segment.tabs);
  }
  return out;
}

/** Draggable ids in render order: collapsed groups drag by their chip. */
export function dragIdsOf(segments: readonly TabSegment[]): string[] {
  const out: string[] = [];
  for (const segment of segments) {
    if (segment.type === 'tab') out.push(segment.tab.key);
    else if (segment.collapsed) out.push(`${GROUP_DRAG_PREFIX}${segment.id}`);
    else out.push(...segment.tabs.map((tab) => tab.key));
  }
  return out;
}

/** Expand a reordered drag-id list back into a full tab-key order. */
export function tabKeyOrderFromDragIds(
  ids: readonly string[],
  segments: readonly TabSegment[],
): string[] {
  const groups = new Map<string, string[]>();
  for (const segment of segments) {
    if (segment.type === 'group') {
      groups.set(
        segment.id,
        segment.tabs.map((tab) => tab.key),
      );
    }
  }
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(key);
  };
  for (const id of ids) {
    if (!id.startsWith(GROUP_DRAG_PREFIX)) {
      push(id);
      continue;
    }
    for (const key of groups.get(id.slice(GROUP_DRAG_PREFIX.length)) ?? []) push(key);
  }
  return out;
}

/** Group id for each grouped tab key. */
export function groupIdByTabKey(segments: readonly TabSegment[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const segment of segments) {
    if (segment.type !== 'group') continue;
    for (const tab of segment.tabs) out.set(tab.key, segment.id);
  }
  return out;
}

/** Ids of groups that currently earn a chip (≥ {@link MIN_GROUP_TABS} members). */
export function liveGroupIdsOf(segments: readonly TabSegment[]): Set<string> {
  const out = new Set<string>();
  for (const segment of segments) {
    if (segment.type === 'group') out.add(segment.id);
  }
  return out;
}

export function findGroup(
  segments: readonly TabSegment[],
  id: string,
): TabGroupSegment | undefined {
  return segments.find(
    (segment): segment is TabGroupSegment => segment.type === 'group' && segment.id === id,
  );
}

/** The collapsed group holding `tabKey`, if the learner navigated back into one. */
export function collapsedGroupContaining(
  segments: readonly TabSegment[],
  tabKey: string,
): TabGroupSegment | undefined {
  return segments.find(
    (segment): segment is TabGroupSegment =>
      segment.type === 'group' &&
      segment.collapsed &&
      segment.tabs.some((tab) => tab.key === tabKey),
  );
}

/**
 * Tab to show when `groupId` collapses while holding the open page. Prefer the
 * tab immediately left of the group run (Chrome’s neighbour), else the one to
 * its right — never a sibling still inside the run, and never the store’s
 * interleaved neighbour.
 */
export function tabOutsideGroup(segments: readonly TabSegment[], groupId: string): AppTab | null {
  const index = segments.findIndex((segment) => segment.type === 'group' && segment.id === groupId);
  if (index < 0) return null;
  const edgeTab = (segment: TabSegment, side: 'left' | 'right'): AppTab | null => {
    if (segment.type === 'tab') return segment.tab;
    if (segment.tabs.length === 0) return null;
    return side === 'left'
      ? (segment.tabs[segment.tabs.length - 1] ?? null)
      : (segment.tabs[0] ?? null);
  };
  for (let i = index - 1; i >= 0; i -= 1) {
    const tab = edgeTab(segments[i]!, 'left');
    if (tab) return tab;
  }
  for (let i = index + 1; i < segments.length; i += 1) {
    const tab = edgeTab(segments[i]!, 'right');
    if (tab) return tab;
  }
  return null;
}
