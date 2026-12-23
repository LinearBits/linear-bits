import { useId, useMemo } from 'react';
import { CheckIcon, ChevronDownIcon, LockIcon } from 'lucide-react';
import { HeaderMenuPanel } from './HeaderMenuPanel';
import { useHeaderSplitMenu } from './useHeaderSplitMenu';
import type { NavItem } from './navItems';

interface ToolGroup {
  heading: string | null;
  items: NavItem[];
}

function groupToolsMenu(items: NavItem[]): ToolGroup[] {
  const groups: ToolGroup[] = [];
  for (const entry of items) {
    const heading = entry.menuGroup ?? null;
    const prev = groups[groups.length - 1];
    if (prev && prev.heading === heading) {
      prev.items.push(entry);
    } else {
      groups.push({ heading, items: [entry] });
    }
  }
  return groups;
}

export function ToolsNavPill({ item, iconOnly = false }: { item: NavItem; iconOnly?: boolean }) {
  const menuId = useId();
  const Icon = item.icon;
  const entries = useMemo(() => item.menu ?? [], [item.menu]);
  const groups = useMemo(() => groupToolsMenu(entries), [entries]);

  const {
    open,
    close,
    onCaretClick,
    onHoverEnter,
    onHoverLeave,
    shellRef,
    caretRef,
    panelRef,
    panelStyle,
    focusIndex,
    onMenuBlur,
    onMenuKeyDown,
    onCaretKeyDown,
  } = useHeaderSplitMenu(entries.length, { align: 'right', panelWidth: 320, gap: 8 });
  const mounted = open && Boolean(panelStyle);

  return (
    <div
      className="app-header-tools-pill-wrap"
      data-open={open ? '' : undefined}
      ref={shellRef}
      onBlur={onMenuBlur}
      onPointerEnter={onHoverEnter}
      onPointerLeave={onHoverLeave}
    >
      <button
        tabIndex={0}
        ref={caretRef}
        type="button"
        onClick={() => {
          if (!entries.length) {
            item.onSelect();
            return;
          }
          onCaretClick();
        }}
        onKeyDown={entries.length ? onCaretKeyDown : undefined}
        className={`app-header-nav__pill app-header-tools-pill ${
          iconOnly ? 'app-header-nav__pill--icon' : ''
        }`}
        data-skin="tools"
        data-tier="secondary"
        data-active={item.active ? '' : undefined}
        aria-label={item.label}
        aria-haspopup={entries.length ? 'menu' : undefined}
        aria-expanded={entries.length ? open : undefined}
        aria-controls={mounted && entries.length ? menuId : undefined}
        title={open ? undefined : iconOnly ? item.label : undefined}
      >
        <Icon className="app-header-nav__leading-icon h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!iconOnly && <span className="app-header-nav__label">{item.label}</span>}
        {entries.length > 0 && !iconOnly && (
          <ChevronDownIcon
            className="app-header-tools-pill__chevron h-3 w-3 shrink-0"
            aria-hidden="true"
          />
        )}
      </button>

      {entries.length > 0 && (
        <HeaderMenuPanel
          open={mounted}
          ref={panelRef}
          id={menuId}
          aria-label={item.menuLabel ?? item.label}
          onKeyDown={onMenuKeyDown}
          onPointerEnter={onHoverEnter}
          onPointerLeave={onHoverLeave}
          className="app-header-tools-pill__menu"
          style={panelStyle}
        >
          {groups.map((group, groupIndex) => (
            <div
              key={group.heading ?? `group-${groupIndex}`}
              className="app-header-tools-pill__group"
            >
              {groupIndex > 0 && <hr className="app-header-tools-pill__sep" />}
              {group.heading && (
                <div className="app-header-tools-pill__group-label" role="presentation">
                  {group.heading}
                </div>
              )}
              {group.items.map((entry) => {
                const EntryIcon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="menuitem"
                    tabIndex={entries[focusIndex] === entry ? 0 : -1}
                    aria-current={entry.active ? 'page' : undefined}
                    data-active={entry.active ? '' : undefined}
                    onClick={() => {
                      close();
                      caretRef.current?.focus();
                      entry.onSelect();
                    }}
                    onMouseEnter={() => entry.onWarm?.()}
                    onFocus={() => entry.onWarm?.()}
                    className="app-header-tools-pill__item"
                  >
                    <EntryIcon
                      className="app-header-tools-pill__item-icon h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="app-header-tools-pill__item-body">
                      <span className="app-header-tools-pill__item-row">
                        <span className="app-header-tools-pill__item-label">{entry.label}</span>
                        {entry.planLocked && (
                          <LockIcon className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                        )}
                        {entry.badge && (
                          <span className="app-header-tools-pill__item-badge">{entry.badge}</span>
                        )}
                      </span>
                      {entry.description && (
                        <span className="app-header-tools-pill__item-desc">
                          {entry.description}
                        </span>
                      )}
                    </span>
                    {entry.active && (
                      <CheckIcon className="app-header-menu__current" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </HeaderMenuPanel>
      )}
    </div>
  );
}
