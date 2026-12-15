import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { reorderIds } from '@/lib/dnd/reorder';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { isLiveCatalogReady, useLiveCatalog } from '@/content/catalogStore';
import { useAppTabs } from './useAppTabs';
import { appTabGroupsStore, pruneCollapsedGroups, setGroupCollapsed } from './appTabGroupsStore';
import {
  GROUP_DRAG_PREFIX,
  collapsedGroupContaining,
  dragIdsOf,
  findGroup,
  flattenSegments,
  groupIdByTabKey,
  groupTabs,
  liveGroupIdsOf,
  tabKeyOrderFromDragIds,
  tabOutsideGroup,
  visibleTabsOf,
  type TabGroupSegment,
} from './tabGroup';
import { CollapsedGroup, ExpandedGroup, SortableTab, type StripActions } from './AppTabStripItems';
import {
  AppTabContextMenu,
  menuPoint,
  type TabMenu,
  type TabMenuTarget,
} from './AppTabContextMenu';
import './appTabStrip.css';

/**
 * Stable options so `useSensor` does not mint a new sensor on every strip
 * render. A fresh options object rebuilds every tab's drag listeners and makes
 * the row re-render with the page around it.
 */
const POINTER_SENSOR_OPTIONS = { activationConstraint: { distance: 6 } };

export function AppTabStrip() {
  const {
    tabs,
    activeKey,
    activate,
    close,
    closeMany,
    closeOthers,
    closeToRight,
    togglePinned,
    reorder,
  } = useAppTabs();
  const catalog = useLiveCatalog();
  const getItem = catalog.getItem;
  const collapsedIds = appTabGroupsStore.use();
  const [menu, setMenu] = useState<TabMenu | null>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });
  const listRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  /**
   * Groups folded while `key` was the open page. The reveal effect must not
   * undo that fold until the learner opens a different tab inside the group.
   */
  const heldCollapseRef = useRef<{ key: string; ids: Set<string> } | null>(null);
  const actionsRef = useRef<StripActions | null>(null);
  if (actionsRef.current == null) {
    actionsRef.current = {
      activate() {},
      closeTab() {},
      togglePin() {},
      tabMenu() {},
      tabKeyDown() {},
      toggleGroup() {},
      closeGroup() {},
      groupMenu() {},
      groupKeyDown() {},
    };
  }
  const actions = actionsRef.current;
  // A short drag threshold keeps a plain click on a tab a click, not a drag.
  const sensors = useSensors(useSensor(PointerSensor, POINTER_SENSOR_OPTIONS));

  const segments = useMemo(
    () => groupTabs(tabs, catalog, new Set(collapsedIds)),
    [tabs, catalog, collapsedIds],
  );
  const stripTabs = useMemo(() => flattenSegments(segments), [segments]);
  const visibleTabs = useMemo(() => visibleTabsOf(segments), [segments]);
  const dragIds = useMemo(() => dragIdsOf(segments), [segments]);
  const groupOfTab = useMemo(() => groupIdByTabKey(segments), [segments]);
  const liveGroupIds = useMemo(() => liveGroupIdsOf(segments), [segments]);
  const activeIndex = useMemo(
    () => (activeKey ? visibleTabs.findIndex((tab) => tab.key === activeKey) : -1),
    [activeKey, visibleTabs],
  );

  const restoreMenuFocus = useCallback((key?: string) => {
    if (!key || !listRef.current) return;
    const safe = globalThis.CSS?.escape?.(key) ?? key.replace(/["\\]/g, '\\$&');
    const tab = listRef.current.querySelector<HTMLElement>(`[data-tab-key="${safe}"][role="tab"]`);
    if (tab) {
      tab.focus();
      return;
    }
    listRef.current
      .querySelector<HTMLElement>(`[data-tab-group="${safe}"] [data-tab-group-chip]`)
      ?.focus();
  }, []);

  const closeMenu = useCallback(
    (opts?: { restore?: boolean }) => {
      const restoreKey = opts?.restore === false ? undefined : menu?.restoreFocusKey;
      setMenu(null);
      if (restoreKey) {
        requestAnimationFrame(() => restoreMenuFocus(restoreKey));
      }
    },
    [menu?.restoreFocusKey, restoreMenuFocus],
  );

  // Close / activate neighbours walk the store, so keep it in the same order the
  // strip shows — otherwise an interleaved open (A, Plans, A) makes “close” and
  // “close to the right” land on the wrong tab.
  useLayoutEffect(() => {
    if (stripTabs.length !== tabs.length) return;
    if (stripTabs.every((tab, index) => tab.key === tabs[index]?.key)) return;
    reorder(stripTabs.map((tab) => tab.key));
  }, [stripTabs, tabs, reorder]);

  // A category that falls back under two open tabs must not keep a stale fold
  // that would reappear the next time a second tab joins it. Only write when
  // something is actually stale — a no-op store update still reloads from
  // localStorage and would notify forever.
  // The empty boot catalog groups nothing (a cold load of a route that never
  // loads the catalog), and pruning against it erased every saved fold.
  useLayoutEffect(() => {
    if (!isLiveCatalogReady()) return;
    if (!collapsedIds.some((id) => !liveGroupIds.has(id))) return;
    pruneCollapsedGroups(liveGroupIds);
  }, [liveGroupIds, collapsedIds, catalog]);

  useEffect(() => {
    if (!menu) return;
    // Portaled menus sit outside the React root, so React stopPropagation does
    // not keep the native event from reaching window — ignore presses inside.
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      closeMenu({ restore: false });
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, closeMenu]);

  // role="menu" promises managed focus — park on the first item once open.
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [menu]);

  // Reveal a collapsed group only when the open page moves into it (a link,
  // refresh, or the neighbour that took over a close). Folding the group that
  // already contains this page has to stay folded — including when there is
  // nowhere else to send the page.
  useLayoutEffect(() => {
    if (!activeKey) return;
    const group = collapsedGroupContaining(segments, activeKey);
    const held = heldCollapseRef.current;
    if (!group) {
      if (held && held.key !== activeKey) heldCollapseRef.current = null;
      return;
    }
    if (held?.key === activeKey && held.ids.has(group.id)) return;
    held?.ids.delete(group.id);
    setGroupCollapsed(group.id, false);
  }, [activeKey, segments]);

  // Scroll once the active tab is actually in the strip — including the frame
  // an auto-expand remounts members that were hidden while the group was folded.
  useEffect(() => {
    if (!activeKey || activeIndex < 0) return;
    const frame = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-tab-key][data-active="true"]`);
      el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeKey, activeIndex]);

  const syncOverflow = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const max = list.scrollWidth - list.clientWidth;
    const left = list.scrollLeft > 1;
    const right = max > 1 && list.scrollLeft < max - 1;
    setOverflow((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  // Edge fades only while content is clipped — otherwise the first/last tab
  // would look washed out on a short strip. The observer stays up; tab changes
  // only reschedule a measure.
  const stripMounted = activeKey != null;
  const overflowFrame = useRef<ReturnType<typeof createAnimationFrameScheduler> | null>(null);
  useLayoutEffect(() => {
    if (!stripMounted) return;
    const list = listRef.current;
    if (!list) return;
    const frame = createAnimationFrameScheduler(syncOverflow);
    overflowFrame.current = frame;
    frame.schedule();
    list.addEventListener('scroll', frame.schedule, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(frame.schedule) : null;
    ro?.observe(list);
    return () => {
      list.removeEventListener('scroll', frame.schedule);
      ro?.disconnect();
      frame.cancel();
      overflowFrame.current = null;
    };
  }, [stripMounted, syncOverflow]);

  useLayoutEffect(() => {
    overflowFrame.current?.schedule();
  }, [syncOverflow, dragIds]);

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const activeId = String(active.id);
      const overId = String(over.id);
      // Member tabs stay inside their category run; only whole groups and loose
      // tabs move past a group boundary (Chrome keeps a group contiguous).
      const activeGroup = activeId.startsWith(GROUP_DRAG_PREFIX)
        ? null
        : (groupOfTab.get(activeId) ?? null);
      const overGroup = overId.startsWith(GROUP_DRAG_PREFIX)
        ? overId.slice(GROUP_DRAG_PREFIX.length)
        : (groupOfTab.get(overId) ?? null);
      if (activeGroup && activeGroup !== overGroup) return;
      const next = reorderIds(dragIds, event);
      if (next === dragIds) return;
      reorder(tabKeyOrderFromDragIds(next, segments));
    },
    [dragIds, groupOfTab, segments, reorder],
  );

  /** Roving focus only — activating on arrow would navigate on every keypress. */
  const stripFocusables = useCallback((): HTMLElement[] => {
    return Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="tab"], [data-tab-group-chip]') ?? [],
    );
  }, []);

  const focusStripItem = useCallback(
    (index: number) => {
      const buttons = stripFocusables();
      buttons[index]?.focus();
    },
    [stripFocusables],
  );

  const focusAfterTabClose = useCallback(
    (closedKey: string) => {
      const keys = visibleTabs.map((tab) => tab.key);
      const index = keys.indexOf(closedKey);
      const neighborKey = keys[index + 1] ?? keys[index - 1] ?? null;
      requestAnimationFrame(() => {
        if (!neighborKey || !listRef.current) {
          listRef.current?.querySelector<HTMLElement>('[role="tab"]')?.focus();
          return;
        }
        const safe = globalThis.CSS?.escape?.(neighborKey) ?? neighborKey.replace(/["\\]/g, '\\$&');
        listRef.current.querySelector<HTMLElement>(`[data-tab-key="${safe}"][role="tab"]`)?.focus();
      });
    },
    [visibleTabs],
  );

  /** Focus `key` once it is on screen: an unfolding group renders it a frame or two later. */
  const focusTabWhenShown = useCallback((key: string, framesLeft = 4) => {
    requestAnimationFrame(() => {
      const safe = globalThis.CSS?.escape?.(key) ?? key.replace(/["\\]/g, '\\$&');
      const el = listRef.current?.querySelector<HTMLElement>(
        `[data-tab-key="${safe}"][role="tab"]`,
      );
      if (el) el.focus();
      else if (framesLeft > 0) focusTabWhenShown(key, framesLeft - 1);
    });
  }, []);

  const closeTabAndFocus = useCallback(
    (key: string) => {
      if (key !== activeKey) {
        focusAfterTabClose(key);
        close(key);
        return;
      }
      // The tab that takes over is picked in strip order, members of folded
      // groups included, and focus follows it. Focus used to go to the next
      // *visible* tab while the page went to a folded neighbour (which then
      // unfolded), so focus and the selected tab disagreed.
      const index = stripTabs.findIndex((tab) => tab.key === key);
      const neighbor = stripTabs[index + 1] ?? stripTabs[index - 1] ?? null;
      if (neighbor) focusTabWhenShown(neighbor.key);
      else focusAfterTabClose(key);
      close(key, neighbor?.key ?? null);
    },
    [activeKey, close, focusAfterTabClose, focusTabWhenShown, stripTabs],
  );

  const closeGroup = useCallback(
    (id: string) => {
      heldCollapseRef.current?.ids.delete(id);
      const group = findGroup(segments, id);
      if (!group) return;
      closeMany(group.tabs.filter((tab) => !tab.pinned).map((tab) => tab.key));
      // Whatever survives (pinned tabs, or the category reopened later) should
      // come back visible rather than inherit a collapse the group no longer has.
      setGroupCollapsed(id, false);
    },
    [closeMany, segments],
  );

  const onStripKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>, opts?: { closeKey?: string; closeGroupId?: string }) => {
      const buttons = stripFocusables();
      const count = buttons.length;
      const index = buttons.indexOf(event.currentTarget);
      if (count === 0 || index < 0) return;
      if (event.key === 'ArrowRight') focusStripItem((index + 1) % count);
      else if (event.key === 'ArrowLeft') focusStripItem((index - 1 + count) % count);
      else if (event.key === 'Home') focusStripItem(0);
      else if (event.key === 'End') focusStripItem(count - 1);
      else if (event.key === 'Delete' && opts?.closeKey) closeTabAndFocus(opts.closeKey);
      else if (event.key === 'Delete' && opts?.closeGroupId) closeGroup(opts.closeGroupId);
      else if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
        const rect = event.currentTarget.getBoundingClientRect();
        const target: TabMenuTarget = opts?.closeKey
          ? { kind: 'tab', key: opts.closeKey }
          : opts?.closeGroupId
            ? { kind: 'group', id: opts.closeGroupId }
            : { kind: 'tab', key: '' };
        if (target.kind === 'tab' && !target.key) return;
        const restoreFocusKey = opts?.closeKey ?? opts?.closeGroupId;
        setMenu({
          ...target,
          ...menuPoint(rect.left + rect.width / 2, rect.bottom + 4),
          ...(restoreFocusKey ? { restoreFocusKey } : {}),
        });
      } else return;
      event.preventDefault();
    },
    [stripFocusables, focusStripItem, closeTabAndFocus, closeGroup],
  );

  const onMenuKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'),
    );
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : event.key === 'ArrowDown'
            ? (current + 1 + items.length) % items.length
            : (current - 1 + items.length) % items.length;
    items[next]?.focus();
  }, []);

  const toggleGroup = (segment: TabGroupSegment) => {
    if (segment.collapsed) {
      heldCollapseRef.current?.ids.delete(segment.id);
      setGroupCollapsed(segment.id, false);
      return;
    }
    const holdsActive = !!activeKey && segment.tabs.some((tab) => tab.key === activeKey);
    if (holdsActive && activeKey) {
      const held = heldCollapseRef.current;
      if (!held || held.key !== activeKey) {
        heldCollapseRef.current = { key: activeKey, ids: new Set([segment.id]) };
      } else {
        held.ids.add(segment.id);
      }
    }
    // Fold first so a slow handoff cannot paint the group open again.
    setGroupCollapsed(segment.id, true);
    if (!holdsActive || !activeKey) return;
    const outside = tabOutsideGroup(segments, segment.id);
    if (outside && outside.key !== activeKey) activate(outside);
  };

  const openMenu = (target: TabMenuTarget) => (event: MouseEvent) => {
    event.preventDefault();
    setMenu({
      ...target,
      ...menuPoint(event.clientX, event.clientY),
      restoreFocusKey: target.kind === 'tab' ? target.key : target.id,
    });
  };

  actions.activate = (tab) => activate(tab);
  actions.closeTab = closeTabAndFocus;
  actions.togglePin = togglePinned;
  actions.tabMenu = (event, key) => openMenu({ kind: 'tab', key })(event);
  actions.tabKeyDown = (event, key) => onStripKeyDown(event, { closeKey: key });
  actions.toggleGroup = toggleGroup;
  actions.closeGroup = closeGroup;
  actions.groupMenu = (event, id) => openMenu({ kind: 'group', id })(event);
  actions.groupKeyDown = (event, id) => onStripKeyDown(event, { closeGroupId: id });

  // Marketing pages, the swipe deck and public booking have no place in the
  // strip; on those surfaces the current URL resolves to no tab at all.
  if (!activeKey) return null;

  const menuTab = menu?.kind === 'tab' ? tabs.find((tab) => tab.key === menu.key) : undefined;
  const menuIndex = menuTab ? stripTabs.findIndex((tab) => tab.key === menuTab.key) : -1;
  const canCloseOthers = !!menuTab && tabs.some((tab) => tab.key !== menuTab.key && !tab.pinned);
  const canCloseToRight =
    menuIndex >= 0 && stripTabs.slice(menuIndex + 1).some((tab) => !tab.pinned);
  const menuGroupId =
    menu?.kind === 'group' ? menu.id : menuTab ? (groupOfTab.get(menuTab.key) ?? null) : null;
  const menuGroup = menuGroupId ? findGroup(segments, menuGroupId) : undefined;
  const canCloseGroup = !!menuGroup && menuGroup.tabs.some((tab) => !tab.pinned);

  // A landmark of its own: the strip is navigation between recent pages, not
  // the page's content, so screen readers can skip it and `main` starts with
  // the page (App mounts it outside `main`).
  return (
    <nav aria-label="Recent pages" className="app-tab-strip flex w-full shrink-0 items-stretch">
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <SortableContext items={dragIds} strategy={horizontalListSortingStrategy}>
          <div
            className="app-tab-strip__scroll"
            data-overflow-left={overflow.left || undefined}
            data-overflow-right={overflow.right || undefined}
          >
            <div
              ref={listRef}
              role="tablist"
              aria-label="Open tabs"
              aria-orientation="horizontal"
              className="app-tab-strip__list"
            >
              {segments.map((segment) => {
                if (segment.type === 'tab') {
                  return (
                    <SortableTab
                      key={segment.tab.key}
                      tab={segment.tab}
                      active={segment.tab.key === activeKey}
                      actions={actions}
                      getItem={getItem}
                    />
                  );
                }
                const hasActive = segment.tabs.some((tab) => tab.key === activeKey);
                if (segment.collapsed) {
                  return (
                    <CollapsedGroup
                      key={`group:${segment.id}`}
                      segment={segment}
                      hasActive={hasActive}
                      actions={actions}
                    />
                  );
                }
                return (
                  <ExpandedGroup
                    key={`group:${segment.id}`}
                    segment={segment}
                    hasActive={hasActive}
                    activeKey={activeKey}
                    actions={actions}
                    getItem={getItem}
                  />
                );
              })}
            </div>
          </div>
        </SortableContext>
      </DndContext>

      {/* Portaled so `.app-tab-strip { isolation: isolate }` and the route
          stacking context cannot paint the page over the menu. */}
      {menu ? (
        <AppTabContextMenu
          menu={menu}
          menuRef={menuRef}
          menuTab={menuTab}
          menuGroup={menuGroup}
          canCloseOthers={canCloseOthers}
          canCloseToRight={canCloseToRight}
          canCloseGroup={canCloseGroup}
          onMenuKeyDown={onMenuKeyDown}
          closeMenu={closeMenu}
          togglePinned={togglePinned}
          closeTabAndFocus={closeTabAndFocus}
          closeOthers={closeOthers}
          closeToRight={closeToRight}
          toggleGroup={toggleGroup}
          closeGroup={closeGroup}
        />
      ) : null}
    </nav>
  );
}
