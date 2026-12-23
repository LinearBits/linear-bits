import { useId } from 'react';
import { HeaderMenuPanel } from './HeaderMenuPanel';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { MemoryBrainMark } from './HeaderWayfindingIcons';
import type { NavItem } from './navItems';
import { useHeaderSplitMenu } from './useHeaderSplitMenu';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';

/**
 * Compact Memory brain pass — same row as BigO City, without the wide
 * portrait stack. The brain mark is the destination; the word is backup.
 *
 * When the item carries companion pages (`item.menu`) the pass grows a second
 * half: a hairline, then a caret that opens them. The brain half keeps doing
 * exactly what it always did — one click, straight into the Memory House — so
 * the menu is an addition to the control, never a redirection of it.
 */
export function MemoryNavPill({ item, iconOnly = false }: { item: NavItem; iconOnly?: boolean }) {
  const menu = item.menu ?? [];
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

  const trigger = (
    <button
      tabIndex={0}
      type="button"
      onClick={item.onSelect}
      onPointerEnter={item.onWarm}
      onFocus={item.onWarm}
      className={cn(
        'app-header-nav__pill app-header-nav__pill--memory app-header-memory-pill',
        iconOnly && 'app-header-nav__pill--icon justify-center px-2 sm:px-2.5',
      )}
      data-skin="memory"
      data-active={item.active || item.activeArea ? '' : undefined}
      aria-label={item.planLocked ? `${item.label}${PRO_LOCK_SR_SUFFIX}` : item.label}
      title={open ? undefined : iconOnly ? item.label : undefined}
      aria-current={item.active ? 'page' : undefined}
    >
      <span
        className={cn('app-header-memory-pill__mark', item.planLocked && PRO_LOCK_HOST)}
        aria-hidden
      >
        <MemoryBrainMark />
        {item.planLocked ? <ProLockBadge /> : null}
      </span>
      {iconOnly ? null : <span className="app-header-memory-pill__word">{item.label}</span>}
    </button>
  );

  if (!menu.length) return trigger;

  const familyActive = item.active || item.activeArea || menu.some((entry) => entry.active);

  return (
    <div
      className="app-header-memory-nav"
      ref={shellRef}
      onBlur={onMenuBlur}
      onPointerEnter={onHoverEnter}
      onPointerLeave={onHoverLeave}
      // The pass reads as "you are somewhere in Memory" while a companion page
      // is open, even though the House button itself is not the current page.
      data-family-active={familyActive ? '' : undefined}
    >
      {trigger}
      <span className="app-header-memory-nav__divider" aria-hidden />
      <button
        tabIndex={0}
        ref={caretRef}
        type="button"
        className="app-header-memory-pill app-header-memory-nav__caret"
        data-skin="memory"
        data-active={item.active ? '' : undefined}
        aria-label={`More ${item.label} pages`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={onCaretClick}
        onKeyDown={onCaretKeyDown}
      >
        <ChevronDownIcon className="app-header-memory-nav__caret-icon" aria-hidden />
      </button>

      <HeaderMenuPanel
        open={open && Boolean(panelStyle)}
        ref={panelRef}
        id={menuId}
        aria-label={`${item.label} pages`}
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
              data-memory-menu-item
              role="menuitem"
              tabIndex={index === focusIndex ? 0 : -1}
              className="app-header-memory-menu__row"
              data-active={entry.active ? '' : undefined}
              aria-current={entry.active ? 'page' : undefined}
              onPointerEnter={entry.onWarm}
              onFocus={entry.onWarm}
              onClick={() => {
                close();
                // Focus goes back to the control the menu belongs to;
                // otherwise the next page mounts with focus on <body>.
                caretRef.current?.focus();
                entry.onSelect();
              }}
            >
              <Icon className="app-header-memory-menu__icon" aria-hidden />
              <span className="app-header-memory-menu__copy">
                <span className="app-header-memory-menu__heading">
                  <span className="app-header-memory-menu__label">{entry.label}</span>
                  {entry.badge ? (
                    <span className="app-header-memory-menu__badge">{entry.badge}</span>
                  ) : null}
                </span>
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
