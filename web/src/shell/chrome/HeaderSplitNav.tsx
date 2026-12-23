import { useId, type ReactNode } from 'react';
import { HeaderMenuPanel } from './HeaderMenuPanel';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import type { NavItem } from './navItems';
import { useHeaderSplitMenu } from './useHeaderSplitMenu';

/**
 * Pill plus a caret, same split as the Memory pass. The pill keeps its own
 * destination; the caret opens `item.menu`. Used for Interviews on My.
 */
export function HeaderSplitNav({ item, trigger }: { item: NavItem; trigger: ReactNode }) {
  const menu = item.menu ?? [];
  const menuLabel = item.menuLabel ?? `More ${item.label} pages`;
  const menuId = useId();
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
  } = useHeaderSplitMenu(menu.length);
  const menuActive = menu.some((entry) => entry.active);

  if (!menu.length) return trigger;

  return (
    <div
      className="app-header-split-nav"
      data-family-active={item.active || menuActive ? '' : undefined}
      ref={shellRef}
      onBlur={onMenuBlur}
      onPointerEnter={onHoverEnter}
      onPointerLeave={onHoverLeave}
    >
      {trigger}
      <span className="app-header-split-nav__divider" aria-hidden />
      <button
        tabIndex={0}
        ref={caretRef}
        type="button"
        className="app-header-nav__pill app-header-split-nav__caret"
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={onCaretClick}
        onKeyDown={onCaretKeyDown}
      >
        <ChevronDownIcon className="app-header-split-nav__caret-icon" aria-hidden />
      </button>

      <HeaderMenuPanel
        open={open && Boolean(panelStyle)}
        ref={panelRef}
        id={menuId}
        aria-label={menuLabel}
        className="app-header-memory-menu"
        style={panelStyle}
        onKeyDown={onMenuKeyDown}
        onPointerEnter={onHoverEnter}
        onPointerLeave={onHoverLeave}
      >
        {menu.map((entry, index) => {
          const Icon = entry.icon;
          return (
            <button
              key={entry.id}
              type="button"
              data-header-menu-item
              role="menuitem"
              tabIndex={index === focusIndex ? 0 : -1}
              className="app-header-memory-menu__row"
              data-active={entry.active ? '' : undefined}
              aria-current={entry.active ? 'page' : undefined}
              onPointerEnter={entry.onWarm}
              onFocus={entry.onWarm}
              onClick={() => {
                close();
                caretRef.current?.focus();
                entry.onSelect();
              }}
            >
              <Icon className="app-header-memory-menu__icon" aria-hidden />
              <span className="app-header-memory-menu__copy">
                <span className="app-header-memory-menu__label">{entry.label}</span>
                {entry.description ? (
                  <span className="app-header-memory-menu__desc">{entry.description}</span>
                ) : null}
              </span>
              {entry.active && (
                <CheckIcon className="app-header-menu__current" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </HeaderMenuPanel>
    </div>
  );
}
