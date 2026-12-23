import { LockIcon } from 'lucide-react';
import { HeaderSplitNav } from './HeaderSplitNav';
import { MemoryNavPill } from './MemoryNavPill';
import { ToolsNavPill } from './ToolsNavPill';
import type { NavGroup, NavItem } from './navItems';
import './appHeaderNav.css';

function NavPill({ item, split = false }: { item: NavItem; split?: boolean }) {
  const Icon = item.icon;
  const compact = item.iconOnly;
  const cls = [
    'app-header-nav__pill',
    compact && 'app-header-nav__pill--icon',
    split && 'app-header-split-nav__main',
  ]
    .filter(Boolean)
    .join(' ');

  const content = compact ? (
    <Icon className="h-4 w-4" aria-hidden="true" />
  ) : (
    <>
      <Icon className="app-header-nav__leading-icon h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="app-header-nav__label">{item.label}</span>
      {item.planLocked && <LockIcon className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
    </>
  );

  const shared = {
    'data-active': item.active || item.activeArea ? '' : undefined,
    'data-tier': item.tier ?? 'core',
    'data-skin': item.skin,
    'aria-current': item.active ? ('page' as const) : undefined,
    'aria-label': item.label,
    title: item.planLocked ? `${item.label} — Pro` : compact ? item.label : undefined,
    onMouseEnter: () => item.onWarm?.(),
    onFocus: () => item.onWarm?.(),
  };

  if (item.href) {
    return (
      <a
        href={item.href}
        onClick={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          ) {
            return;
          }
          event.preventDefault();
          item.onSelect();
        }}
        className={cls}
        {...shared}
      >
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={item.onSelect} className={cls} tabIndex={0} {...shared}>
      {content}
    </button>
  );
}

function HeaderNavItem({ item }: { item: NavItem }) {
  if (item.skin === 'tools') {
    return <ToolsNavPill item={item} iconOnly={Boolean(item.iconOnly)} />;
  }
  if (item.skin === 'memory') {
    return <MemoryNavPill item={item} iconOnly={Boolean(item.iconOnly)} />;
  }
  if (item.menu?.length) {
    return <HeaderSplitNav item={item} trigger={<NavPill item={item} split />} />;
  }
  return <NavPill item={item} />;
}

export function AppHeaderNav({
  primary,
  sidebar = [],
  groups,
  hiddenIds,
  className,
  headerItemIds,
}: {
  primary: NavItem[];
  sidebar?: NavItem[];
  groups: NavGroup[];
  /** Destinations suppressed while the sidebar is already visible. */
  hiddenIds?: ReadonlySet<string>;
  className?: string;
  /** Pin this ordered set of ids into the desktop pill bar when specified. */
  headerItemIds?: readonly string[];
}) {
  const desktopPool = [...primary, ...sidebar, ...groups.flatMap((group) => group.items)];
  const desktopItems = headerItemIds
    ? headerItemIds.flatMap((id) => {
        const match = desktopPool.find((item) => item.id === id);
        return match ? [match] : [];
      })
    : primary;
  const visibleItems = hiddenIds
    ? desktopItems.filter((item) => !hiddenIds.has(item.id))
    : desktopItems;

  const coreItems = visibleItems.filter((item) => item.tier !== 'secondary');
  const secondaryItems = visibleItems.filter((item) => item.tier === 'secondary');

  return (
    <nav
      className={className ? `app-header-nav ${className}` : 'app-header-nav'}
      aria-label="Primary"
    >
      <div className="app-header-nav__desktop-items">
        {coreItems.map((item) => (
          <HeaderNavItem key={item.id} item={item} />
        ))}
        {coreItems.length > 0 && secondaryItems.length > 0 && (
          <span className="app-header-nav__divider" aria-hidden="true" />
        )}
        {secondaryItems.map((item) => (
          <HeaderNavItem key={item.id} item={item} />
        ))}
      </div>
    </nav>
  );
}
