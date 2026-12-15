import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAppHeaderState } from '@/shell/AppHeaderContext';
import { useOptimisticNavKey } from '@/shell/chrome/useOptimisticNavKey';
import {
  appTabsStore,
  closeTab,
  closeTabs,
  neighborTabAfterClose,
  neighborTabAfterCloseMany,
  reorderTabs,
  setTabPinned,
  setTabTitle,
  touchUrl,
  type AppTab,
} from './appTabsStore';
import { currentAppUrl, tabKeyForUrl } from './tabIdentity';

const serverUrl = (): string => '';

export interface AppTabsView {
  tabs: AppTab[];
  /** Key of the tab the address bar is on, or null on surfaces without tabs. */
  activeKey: string | null;
  activate: (tab: AppTab) => void;
  /**
   * Close `key`. When it is the open tab, `neighborKey` names the tab that takes
   * over (the strip passes its own grouped order); omitted, the store order decides.
   */
  close: (key: string, neighborKey?: string | null) => void;
  /** Close a set of tabs together, e.g. every tab in one category group. */
  closeMany: (keys: string[]) => void;
  closeOthers: (key: string) => void;
  closeToRight: (key: string) => void;
  togglePinned: (key: string) => void;
  reorder: (keys: string[]) => void;
}

export function useAppTabs(): AppTabsView {
  const tabs = appTabsStore.use();
  const url = useSyncExternalStore(subscribeAppLocation, currentAppUrl, serverUrl);
  const urlActiveKey = useMemo(() => tabKeyForUrl(url), [url]);
  const { navigateToAppUrl, enterLearn } = useWorkspaceNavigation();
  const headerTitle = useAppHeaderState().title;
  // Clicking a tab used to wait on the heavy route remount before the strip
  // could paint the new selection (active key is URL-derived).
  const { activeKey, select, selectForce } = useOptimisticNavKey(urlActiveKey);

  // Before paint, so arriving somewhere new never shows a strip missing the tab
  // for the page already rendering behind it.
  useLayoutEffect(() => {
    if (url) touchUrl(url);
  }, [url]);

  // The strip is a sibling of the route, so on navigation its effect runs while
  // the header still holds the previous page's title. Drop that one stale sync.
  const skipStaleTitleRef = useRef(false);
  useLayoutEffect(() => {
    skipStaleTitleRef.current = true;
  }, [urlActiveKey]);

  // Only ever publish a real title. `useAppHeader` resets to null on unmount, so
  // writing a fallback here would blank a good title on every route transition —
  // tabs already open with a label derived from their URL.
  useEffect(() => {
    if (!urlActiveKey) return;
    const title = headerTitle?.trim();
    if (!title) {
      // Handoff cleared the previous page — the next non-null title is real.
      skipStaleTitleRef.current = false;
      return;
    }
    if (skipStaleTitleRef.current) {
      skipStaleTitleRef.current = false;
      return;
    }
    setTabTitle(urlActiveKey, title);
  }, [urlActiveKey, headerTitle]);

  const activate = useCallback(
    (tab: AppTab) => {
      select(tab.key, () => navigateToAppUrl(tab.url));
    },
    [navigateToAppUrl, select],
  );

  const closeAndNavigate = useCallback(
    (closeSelection: () => void, destination: AppTab | null) => {
      selectForce(destination?.key ?? null, () => {
        const navigation = destination ? navigateToAppUrl(destination.url) : enterLearn();
        if (navigation !== false) closeSelection();
        return navigation;
      });
    },
    [enterLearn, navigateToAppUrl, selectForce],
  );

  const close = useCallback(
    (key: string, neighborKey?: string | null) => {
      if (key !== activeKey) {
        closeTab(key);
        return;
      }
      const tabs = appTabsStore.get();
      const neighbor =
        neighborKey === undefined
          ? neighborTabAfterClose(tabs, key)
          : (tabs.find((tab) => tab.key === neighborKey) ?? null);
      closeAndNavigate(() => closeTab(key), neighbor);
    },
    [activeKey, closeAndNavigate],
  );

  const closeMany = useCallback(
    (keys: string[], preferredKey?: string) => {
      const closing = new Set(keys);
      const before = appTabsStore.get();
      const active = activeKey ? before.find((tab) => tab.key === activeKey) : undefined;
      if (!active || active.pinned || !closing.has(active.key)) {
        closeTabs(keys);
        return;
      }
      const destination =
        before.find((tab) => tab.key === preferredKey && !closing.has(tab.key)) ??
        neighborTabAfterCloseMany(before, closing, active.key);
      closeAndNavigate(() => closeTabs(keys), destination);
    },
    [activeKey, closeAndNavigate],
  );

  const closeOthers = useCallback(
    (key: string) => {
      closeMany(
        appTabsStore.get().flatMap((tab) => (tab.key === key ? [] : [tab.key])),
        key,
      );
    },
    [closeMany],
  );

  const closeToRight = useCallback(
    (key: string) => {
      const tabs = appTabsStore.get();
      const index = tabs.findIndex((tab) => tab.key === key);
      if (index >= 0)
        closeMany(
          tabs.slice(index + 1).map((tab) => tab.key),
          key,
        );
    },
    [closeMany],
  );

  const togglePinned = useCallback((key: string) => {
    const tab = appTabsStore.get().find((entry) => entry.key === key);
    if (tab) setTabPinned(key, !tab.pinned);
  }, []);

  const reorder = useCallback((keys: string[]) => reorderTabs(keys), []);

  return {
    tabs,
    activeKey,
    activate,
    close,
    closeMany,
    closeOthers,
    closeToRight,
    togglePinned,
    reorder,
  };
}
