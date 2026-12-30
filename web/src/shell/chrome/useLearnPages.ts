import { useEffect, useMemo, useRef } from 'react';
import type { NavItem } from '@/lib/chrome/navTypes';
import { useNavRegistry } from '@/shell/navRegistryContext';
import { pushRecentCommandId } from '@/shell/workspace/commandPaletteHistory';
import { useAppSidebarPrefs } from '@/store/user-prefs/appSidebarPrefs';

function belongsToLearn(item: NavItem) {
  return (
    item.id !== 'admin' &&
    item.skin !== 'jobs' &&
    (item.productMode === undefined || item.productMode === 'learn')
  );
}

export function useLearnPages() {
  const { primary, sidebar, groups } = useNavRegistry();
  return useMemo(() => {
    const pages = new Map<string, NavItem>();
    const grouped = groups
      .filter(({ id }) => id !== 'account' && id !== 'support')
      .flatMap(({ items }) => items);
    for (const item of [...grouped, ...sidebar, ...primary]) {
      if (!belongsToLearn(item)) continue;
      const children = item.menu ?? [];
      if (
        !children.length ||
        (item.id !== 'mastery' && !children.some((child) => child.sameAsParent))
      ) {
        pages.set(item.id, item);
      }
      for (const child of children) {
        if (belongsToLearn(child)) pages.set(child.id, child);
      }
    }
    return pages;
  }, [groups, primary, sidebar]);
}

export function LearnPageHistory() {
  const pages = useLearnPages();
  const [{ recentPages }, patchPrefs] = useAppSidebarPrefs();
  const activeId = [...pages.values()].find((page) => page.active)?.id;
  const lastActive = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (activeId === lastActive.current) return;
    lastActive.current = activeId;
    if (activeId && recentPages[0] !== activeId) {
      patchPrefs({ recentPages: pushRecentCommandId(recentPages, activeId) });
    }
  }, [activeId, recentPages, patchPrefs]);
  return null;
}
