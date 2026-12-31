import { useEffect, useLayoutEffect, useRef } from 'react';
import {
  setHeaderNavHidden,
  setHeaderThemeHidden,
  setUnifiedRailVisible,
} from '@/lib/chrome/unifiedRail';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

interface UseAppDrawerBehaviorArgs {
  pathname: string;
  problemFocused: boolean;
  mobile: boolean;
  showHeader: boolean;
  sidebarHidden: boolean;
  drawerOnlyRail: boolean;
  showUnifiedErpRail: boolean;
  learnWorkspaceRail: boolean;
  hideHeaderNavPills: boolean;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
}

export function useAppDrawerBehavior({
  pathname,
  problemFocused,
  mobile,
  showHeader,
  sidebarHidden,
  drawerOnlyRail,
  showUnifiedErpRail,
  learnWorkspaceRail,
  hideHeaderNavPills,
  menuOpen,
  setMenuOpen,
}: UseAppDrawerBehaviorArgs): void {
  const unifiedRailVisible = showUnifiedErpRail && !drawerOnlyRail;
  const headerNavHidden = showHeader && (hideHeaderNavPills || (learnWorkspaceRail && mobile));
  const headerThemeHidden = showHeader && (learnWorkspaceRail || hideHeaderNavPills);
  const runtime = useAppRuntime();
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;

  useEffect(() => {
    if (menuOpen && (!drawerOnlyRail || !showUnifiedErpRail)) setMenuOpen?.(false);
  }, [drawerOnlyRail, menuOpen, setMenuOpen, showUnifiedErpRail]);

  // Close any open slide-over drawer when navigating to another path or problem.
  const drawerNavKey = `${pathname}:${problemFocused ? '1' : '0'}`;
  const lastDrawerNavKeyRef = useRef(drawerNavKey);
  useEffect(() => {
    if (lastDrawerNavKeyRef.current === drawerNavKey) return;
    lastDrawerNavKeyRef.current = drawerNavKey;
    if (sidebarHidden && menuOpen) setMenuOpen?.(false);
  }, [drawerNavKey, menuOpen, setMenuOpen, sidebarHidden]);

  // Let `[` summon/dismiss the slide-over sidebar on desktop Tier 1 hidden pages too.
  useEffect(() => {
    if (!sidebarHidden || mobile) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.key !== '['
      ) {
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (
          target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.closest('[role="dialog"],[role="alertdialog"],.cm-editor,.monaco-editor')
        ) {
          return;
        }
      }
      event.preventDefault();
      setMenuOpen(!menuOpenRef.current);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobile, setMenuOpen, sidebarHidden]);

  // Layout effects: Jobs and the account menu read these on their first paint.
  useLayoutEffect(
    () => setUnifiedRailVisible(unifiedRailVisible, runtime),
    [runtime, unifiedRailVisible],
  );
  useLayoutEffect(() => setHeaderNavHidden(headerNavHidden, runtime), [headerNavHidden, runtime]);
  useLayoutEffect(
    () => setHeaderThemeHidden(headerThemeHidden, runtime),
    [headerThemeHidden, runtime],
  );
  useLayoutEffect(
    () => () => {
      setUnifiedRailVisible(false, runtime);
      setHeaderNavHidden(false, runtime);
      setHeaderThemeHidden(false, runtime);
    },
    [runtime],
  );
}
