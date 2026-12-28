import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDownIcon } from 'lucide-react';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { RecallEditorMenuItem } from './recallEditorControls';
import { ToolbarGroup, ToolbarGroupBtn } from './ToolbarGroup';

const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]';

function menuItemsIn(panel: HTMLElement | null): HTMLElement[] {
  return panel ? Array.from(panel.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)) : [];
}

/** Arrow / Home / End roving across the panel's items, wrapping at the ends. */
function moveMenuFocus(panel: HTMLElement, key: string): boolean {
  const items = menuItemsIn(panel);
  if (items.length === 0) return false;
  const current = items.indexOf(document.activeElement as HTMLElement);
  let next: number;
  if (key === 'ArrowDown' || key === 'ArrowRight') next = current < 0 ? 0 : current + 1;
  else if (key === 'ArrowUp' || key === 'ArrowLeft')
    next = current < 0 ? items.length - 1 : current - 1;
  else if (key === 'Home') next = 0;
  else if (key === 'End') next = items.length - 1;
  else return false;
  items[(next + items.length) % items.length]?.focus();
  return true;
}

function RecallToolbarMenuPanel({
  items,
  onClose,
}: {
  items: RecallEditorMenuItem[];
  onClose: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="recall-toolbar-menu-panel__body p-1">
      <ToolbarGroup className="recall-toolbar-menu-panel__group w-full flex-wrap">
        {items.map((item) => {
          const isToggle = item.active !== undefined;
          return (
            <ToolbarGroupBtn
              key={item.label}
              role={isToggle ? 'menuitemcheckbox' : 'menuitem'}
              tabIndex={-1}
              {...(item.active !== undefined
                ? { active: item.active, 'aria-checked': item.active }
                : {})}
              title={item.label}
              // Focusable while disabled, as menu items are: a `disabled` button
              // would drop keyboard focus out of the menu when it turns off.
              {...(item.disabled ? { 'aria-disabled': true } : {})}
              aria-label={item.label}
              onClick={() => {
                if (item.disabled) return;
                item.onClick();
                if (!isToggle) onClose();
              }}
              className={cn(
                'recall-toolbar-menu-item h-7 min-w-7 shrink-0 px-1.5 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
                item.danger && 'text-bad hover:bg-bad/10',
              )}
            >
              {item.icon ?? (
                <span className={cn('max-w-[4rem] truncate font-medium', chromeText.xs)}>
                  {item.label}
                </span>
              )}
            </ToolbarGroupBtn>
          );
        })}
      </ToolbarGroup>
    </div>
  );
}

/** Anchored dropdown menu for recall toolbar categories. */
export function RecallToolbarMenu({
  label,
  icon,
  items,
  active,
  badge,
  compact,
  panelWidth = 280,
  header,
  title,
}: {
  label: string;
  icon?: ReactNode;
  items: RecallEditorMenuItem[];
  /** Highlight trigger when any child toggle is active. */
  active?: boolean;
  /** Optional badge (e.g. toggle count) shown on trigger. */
  badge?: number;
  compact?: boolean;
  panelWidth?: number;
  /** Optional custom header slot inside the panel (e.g. font stepper). */
  header?: ReactNode;
  /** Override native tooltip — defaults to `label`. */
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { anchorRef, panelRef, pos, panelStyle } = useAnchoredPopover(
    open,
    close,
    'left',
    panelWidth,
  );
  // Closing unmounts the portalled panel: hand focus back to the trigger when it
  // was inside, rather than dropping it on <body>.
  const closeToTrigger = useCallback(() => {
    if (panelRef.current?.contains(document.activeElement)) anchorRef.current?.focus();
    setOpen(false);
  }, [anchorRef, panelRef]);

  const panelPlaced = open && pos != null;
  useEffect(() => {
    if (!panelPlaced) return;
    menuItemsIn(panelRef.current)[0]?.focus({ preventScroll: true });
  }, [panelPlaced, panelRef]);

  const onPanelKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeToTrigger();
        return;
      }
      if (event.key === 'Tab') {
        // Tab leaves a menu: continue from the trigger, not from the end of <body>.
        closeToTrigger();
        return;
      }
      if (moveMenuFocus(event.currentTarget, event.key)) {
        event.preventDefault();
        // Arrows inside the menu rove its items; they must not reach the
        // window-level problem pager or stage stepper.
        event.stopPropagation();
      }
    },
    [closeToTrigger],
  );

  if (items.length === 0 && !header) return null;

  return (
    <>
      <Tooltip label={title ?? label}>
        <button
          tabIndex={0}
          ref={anchorRef}
          type="button"
          aria-label={title ?? label}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'recall-toolbar-menu-trigger toolbar-group-btn nodrag inline-flex h-6 items-center justify-center gap-0.5 border-r border-edge px-1.5 transition-colors',
            chromeText.xs,
            open || active
              ? 'toolbar-group-btn--active bg-accentbg text-accent'
              : 'toolbar-group-btn--idle text-ink2 hover:bg-panel2 hover:text-ink',
          )}
        >
          {icon}
          {!compact && <span className="max-w-[4.5rem] truncate font-medium">{label}</span>}
          <ChevronDownIcon
            className={cn(
              'h-2.5 w-2.5 shrink-0 opacity-60 transition-transform',
              open && 'rotate-180',
            )}
          />
          {badge != null && badge > 0 && (
            <span className="recall-toolbar-menu-badge ml-0.5 rounded-full bg-accent/20 px-1 font-mono text-[length:var(--fs-2xs)] tabular-nums text-accent">
              {badge}
            </span>
          )}
        </button>
      </Tooltip>

      {open &&
        pos &&
        panelStyle &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label={label}
            onKeyDown={onPanelKeyDown}
            style={panelStyle}
            className="recall-toolbar-menu-panel fixed z-[200] overflow-hidden rounded-lg border border-edge bg-panel shadow-[var(--shadow-xl)]"
          >
            {header && (
              <div
                role="group"
                className="recall-toolbar-menu-panel__header border-b border-edge px-2 py-1.5"
              >
                {header}
              </div>
            )}
            <RecallToolbarMenuPanel items={items} onClose={closeToTrigger} />
          </div>,
          document.body,
        )}
    </>
  );
}
