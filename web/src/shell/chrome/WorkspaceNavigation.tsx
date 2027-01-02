import { UNIFIED_RAIL_COLLAPSED_W, UNIFIED_RAIL_EXPANDED_W } from '@/lib/chrome/unifiedRail';
import { useIsMobile, useMediaQuery } from '@/lib/utils/useMediaQuery';
import { useAppHeaderState } from '@/shell/AppHeaderContext';
import {
  hasExplicitAppSidebarBehavior,
  useAppSidebarBehavior,
} from '@/store/user-prefs/appSidebarPrefs';

export function UnifiedRailPlaceholder({
  collapsed,
  defaultExpanded = false,
}: {
  collapsed: boolean;
  defaultExpanded?: boolean;
}) {
  const mobile = useIsMobile();
  const tablet = useMediaQuery('(min-width: 768px) and (max-width: 1023px)');
  const { variant } = useAppHeaderState();
  const [behavior] = useAppSidebarBehavior();
  if (mobile || variant === 'none') return null;
  const effectiveBehavior = defaultExpanded && !hasExplicitAppSidebarBehavior() ? 'open' : behavior;
  const pinnedOpen = !collapsed && !tablet && effectiveBehavior === 'open';
  return (
    <div
      aria-hidden
      data-unified-rail-placeholder=""
      style={{ width: pinnedOpen ? UNIFIED_RAIL_EXPANDED_W : UNIFIED_RAIL_COLLAPSED_W }}
      className="h-full shrink-0 border-e border-edge bg-[var(--studio-rail,var(--surface))]"
    />
  );
}
