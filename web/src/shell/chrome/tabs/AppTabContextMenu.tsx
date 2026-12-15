import type { KeyboardEvent, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronRight, Pin, PinOff, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { AppTab } from './appTabsStore';
import type { TabGroupSegment } from './tabGroup';

const MENU_ITEM =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-ink2 outline-none transition-colors hover:bg-panel2 hover:text-ink focus-visible:bg-panel2 focus-visible:text-ink disabled:pointer-events-none disabled:text-ink3/60';

/** Roughly the rendered menu, enough to keep it on screen without measuring it. */
const MENU_W = 220;
const MENU_H = 280;

export type TabMenuTarget = { kind: 'tab'; key: string } | { kind: 'group'; id: string };
export type TabMenu = TabMenuTarget & { x: number; y: number; restoreFocusKey?: string };

/** The newest tab sits at the right edge, so its menu is the one that overflows. */
export function menuPoint(clientX: number, clientY: number): { x: number; y: number } {
  const maxX = (globalThis.innerWidth || MENU_W) - MENU_W;
  const maxY = (globalThis.innerHeight || MENU_H) - MENU_H;
  return { x: Math.max(8, Math.min(clientX, maxX)), y: Math.max(8, Math.min(clientY, maxY)) };
}

export function AppTabContextMenu({
  menu,
  menuRef,
  menuTab,
  menuGroup,
  canCloseOthers,
  canCloseToRight,
  canCloseGroup,
  onMenuKeyDown,
  closeMenu,
  togglePinned,
  closeTabAndFocus,
  closeOthers,
  closeToRight,
  toggleGroup,
  closeGroup,
}: {
  menu: TabMenu;
  menuRef: RefObject<HTMLDivElement | null>;
  menuTab: AppTab | undefined;
  menuGroup: TabGroupSegment | undefined;
  canCloseOthers: boolean;
  canCloseToRight: boolean;
  canCloseGroup: boolean;
  onMenuKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  closeMenu: (opts?: { restore?: boolean }) => void;
  togglePinned: (key: string) => void;
  closeTabAndFocus: (key: string) => void;
  closeOthers: (key: string) => void;
  closeToRight: (key: string) => void;
  toggleGroup: (segment: TabGroupSegment) => void;
  closeGroup: (id: string) => void;
}) {
  if (typeof document === 'undefined' || (!menuTab && !menuGroup)) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={menuTab ? `${menuTab.title} tab actions` : `${menuGroup?.title} group actions`}
      style={{ left: menu.x, top: menu.y }}
      onKeyDown={onMenuKeyDown}
      className={cn(
        chromeText.sm,
        'fixed z-[80] min-w-48 rounded-xl border border-edge bg-panel p-1 shadow-theme-md',
      )}
    >
      {menuTab ? (
        <>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM}
            onClick={() => {
              togglePinned(menuTab.key);
              closeMenu();
            }}
          >
            {menuTab.pinned ? (
              <PinOff className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <Pin className="size-3.5 shrink-0" aria-hidden />
            )}
            {menuTab.pinned ? 'Unpin tab' : 'Pin tab'}
          </button>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM}
            onClick={() => {
              closeTabAndFocus(menuTab.key);
              closeMenu({ restore: false });
            }}
          >
            <X className="size-3.5 shrink-0" aria-hidden />
            Close tab
          </button>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM}
            disabled={!canCloseOthers}
            onClick={() => {
              closeOthers(menuTab.key);
              closeMenu({ restore: false });
            }}
          >
            Close other tabs
          </button>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM}
            disabled={!canCloseToRight}
            onClick={() => {
              closeToRight(menuTab.key);
              closeMenu({ restore: false });
            }}
          >
            Close tabs to the right
          </button>
        </>
      ) : null}

      {menuGroup ? (
        <>
          {menuTab ? <div role="separator" className="my-1 h-px bg-edge" /> : null}
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM}
            onClick={() => {
              toggleGroup(menuGroup);
              closeMenu();
            }}
          >
            {menuGroup.collapsed ? (
              <ChevronDown className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <ChevronRight className="size-3.5 shrink-0" aria-hidden />
            )}
            {menuGroup.collapsed ? 'Expand group' : 'Collapse group'}
          </button>
          <button
            type="button"
            role="menuitem"
            className={MENU_ITEM}
            disabled={!canCloseGroup}
            onClick={() => {
              closeGroup(menuGroup.id);
              closeMenu({ restore: false });
            }}
          >
            Close group
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  );
}
