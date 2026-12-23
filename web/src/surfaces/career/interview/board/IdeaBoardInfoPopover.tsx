/**
 * The shared shell the board chrome popovers use (share): anchored, Escape
 * and outside-click close, focus moves in on open and back to the trigger on
 * close. Also the board's shortcut list and tips, shown on the settings
 * dialog's Shortcuts tab.
 */
import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { XIcon } from 'lucide-react';
import { listFocusables } from '@linearbits/shared/ui';
import './idea-board-chrome.css';

export type ChromePlacement = 'below-start' | 'below-end' | 'above-start' | 'above-end';

/**
 * Close on Escape (capture phase, so the board's own Escape handling waits its
 * turn) and on a pointer press outside `ref` and `anchorRef` (the trigger, so
 * clicking it toggles instead of close-then-reopen).
 */
export function useChromeDismiss(
  open: boolean,
  onClose: () => void,
  ref: RefObject<HTMLElement | null>,
  anchorRef?: RefObject<HTMLElement | null> | undefined,
): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (ref.current?.contains(target) || anchorRef?.current?.contains(target)) return;
      close.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, ref, anchorRef]);
}

/**
 * Move focus into `ref` when it opens (`[data-autofocus]`, else the first
 * control in its body) and hand it back to whatever had it before, unless the
 * person already moved focus somewhere else.
 */
export function useChromeFocus(open: boolean, ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = ref.current;
    const body = node?.querySelector<HTMLElement>('[data-chrome-body]') ?? node;
    const target =
      node?.querySelector<HTMLElement>('[data-autofocus]') ??
      (body ? listFocusables(body)[0] : undefined) ??
      node;
    target?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      const lost = !active || active === document.body || !!node?.contains(active);
      if (lost && previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, ref]);
}

/**
 * A chrome menu (view, arrange, mode): Escape and outside presses close it,
 * focus moves in on open, and focus that was inside goes back to the trigger
 * when it closes, by Escape or by a pick. Returns that close for picks.
 */
export function useChromeMenu(
  open: boolean,
  onClose: () => void,
  ref: RefObject<HTMLElement | null>,
  anchorRef: RefObject<HTMLElement | null>,
): () => void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const close = useCallback(() => {
    const active = document.activeElement;
    if (active && ref.current?.contains(active)) anchorRef.current?.focus({ preventScroll: true });
    closeRef.current();
  }, [ref, anchorRef]);
  useChromeDismiss(open, close, ref, anchorRef);
  useChromeFocus(open, ref);
  return close;
}

export interface BoardChromePopoverProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name and visible heading. */
  label: string;
  /** The trigger button: clicks on it do not count as "outside". */
  anchorRef?: RefObject<HTMLElement | null> | undefined;
  /** Where to open relative to the nearest positioned ancestor (default below-end). */
  placement?: ChromePlacement | undefined;
  className?: string | undefined;
  children: ReactNode;
}

export function BoardChromePopover({
  open,
  onClose,
  label,
  anchorRef,
  placement = 'below-end',
  className,
  children,
}: BoardChromePopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  useChromeDismiss(open, onClose, ref, anchorRef);
  useChromeFocus(open, ref);
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      data-placement={placement}
      className={className ? `idea-chrome-pop nodrag ${className}` : 'idea-chrome-pop nodrag'}
      // Board shortcuts (N, Delete…) must not fire while working in the popover.
      onKeyDown={(event) => {
        if (event.key !== 'Escape') event.stopPropagation();
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="idea-chrome-pop__head">
        <strong>{label}</strong>
        <button
          tabIndex={0}
          type="button"
          className="idea-chrome-icon-btn"
          aria-label={`Close ${label.toLowerCase()}`}
          onClick={onClose}
        >
          <XIcon size={14} aria-hidden />
        </button>
      </div>
      <div className="idea-chrome-pop__body" data-chrome-body>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

type Combo = string[];
interface ShortcutGroup {
  title: string;
  items: { label: string; keys: Combo[] }[];
}

function isApple(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

const NON_APPLE_MODIFIERS: Record<string, string> = {
  '⌃': 'Ctrl',
  '⌘': 'Ctrl',
  '⌥': 'Alt',
  '⇧': 'Shift',
};
const NON_APPLE_KEYS: Record<string, string> = {
  ...NON_APPLE_MODIFIERS,
  '⌫': 'Backspace',
  '⌦': 'Delete',
  '↩': 'Enter',
  '⏎': 'Enter',
};

/**
 * A shortcut written with Mac glyphs (`⇧⌘Z`, `⌥A`, `⌫`) as this platform shows
 * it: unchanged on Apple, `Ctrl+Shift+Z` / `Alt+A` / `Backspace` elsewhere.
 * Space-separated combos are formatted one by one.
 */
export function formatKeys(keys: string, apple = isApple()): string {
  if (apple) return keys;
  return keys.replace(/\S+/g, (combo) => {
    const mods = new Set<string>();
    let at = 0;
    while (at < combo.length - 1 && NON_APPLE_MODIFIERS[combo[at]!]) {
      mods.add(NON_APPLE_MODIFIERS[combo[at]!]!);
      at += 1;
    }
    const key = combo.slice(at);
    const order = ['Ctrl', 'Alt', 'Shift'].filter((mod) => mods.has(mod));
    return [...order, NON_APPLE_KEYS[key] ?? key].join('+');
  });
}

function buildShortcutMap(apple: boolean): ReadonlyMap<string, string> {
  const byLabel = new Map<string, string>();
  for (const group of boardShortcutGroups(apple)) {
    for (const item of group.items) {
      const combo = item.keys[0];
      if (combo && !byLabel.has(item.label)) byLabel.set(item.label, combo.join(apple ? '' : '+'));
    }
  }
  return byLabel;
}

const shortcutMaps: ReadonlyMap<boolean, ReadonlyMap<string, string>> = new Map([
  [true, buildShortcutMap(true)],
  [false, buildShortcutMap(false)],
]);

/**
 * The first key of a shortcut-sheet row (by its label) as hint text, e.g.
 * `shortcutFor('Undo')` → `⌘Z` / `Ctrl+Z`. Rail and menu hints read their keys
 * here so they never drift from the Shortcuts tab.
 */
export function shortcutFor(label: string, apple = isApple()): string {
  return shortcutMaps.get(apple)?.get(label) ?? '';
}

export function boardShortcutGroups(apple = isApple()): ShortcutGroup[] {
  const groups = shortcutGroups(apple ? '⌘' : 'Ctrl', apple ? '⌥' : 'Alt');
  if (apple) return groups;
  // Elsewhere the sheet spells keys out (Shift, Backspace, Enter), modifiers
  // first in one order, as formatKeys writes them: Ctrl+Shift+Z.
  const order = ['Ctrl', 'Alt', 'Shift'];
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      keys: item.keys.map((combo) => {
        const spelled = combo.map((key) => NON_APPLE_KEYS[key] ?? key);
        return [
          ...order.filter((mod) => spelled.includes(mod)),
          ...spelled.filter((key) => !order.includes(key)),
        ];
      }),
    })),
  }));
}

function shortcutGroups(mod: string, alt: string): ShortcutGroup[] {
  return [
    {
      title: 'Tools',
      items: [
        { label: 'Select', keys: [['V']] },
        { label: 'Pan', keys: [['H']] },
        { label: 'Pan while held', keys: [['Space']] },
        { label: 'Connect', keys: [['C']] },
        { label: 'Lasso', keys: [['L']] },
        { label: 'Eraser', keys: [['E']] },
        { label: 'Laser pointer', keys: [['K']] },
        { label: 'Cursor chat (live room)', keys: [['T']] },
      ],
    },
    {
      title: 'Create',
      items: [
        { label: 'Components', keys: [['A']] },
        { label: 'Note', keys: [['N']] },
        { label: 'Section', keys: [['S']] },
        { label: 'Problem card', keys: [['P']] },
        { label: 'Memory room', keys: [['M']] },
        { label: 'Duplicate', keys: [[mod, 'D']] },
        { label: 'Group into section', keys: [[mod, 'G']] },
      ],
    },
    {
      title: 'Edit',
      items: [
        { label: 'Edit card', keys: [['Enter']] },
        { label: 'Rename', keys: [['F2']] },
        { label: 'Undo', keys: [[mod, 'Z']] },
        { label: 'Redo', keys: [['⇧', mod, 'Z']] },
        { label: 'Select all', keys: [[mod, 'A']] },
        {
          label: 'Copy · cut · paste',
          keys: [
            [mod, 'C'],
            [mod, 'X'],
            [mod, 'V'],
          ],
        },
        { label: 'Lock · unlock card', keys: [['⇧', 'L']] },
        { label: 'Delete', keys: [['Delete']] },
        { label: 'Deselect · close', keys: [['Esc']] },
      ],
    },
    {
      title: 'View',
      items: [
        { label: 'Search cards', keys: [['/']] },
        { label: 'Shortcuts and tips', keys: [['?']] },
        { label: 'Board settings', keys: [[mod, ',']] },
        { label: 'Fit board', keys: [['F'], ['0'], [mod, '0'], ['⇧', '1']] },
        { label: 'Zoom to selection', keys: [['⇧', '2']] },
        { label: 'Zoom to 100%', keys: [['⇧', '0']] },
        { label: 'Zoom in · out', keys: [['+'], ['−']] },
        { label: 'Previous · next view', keys: [['['], [']']] },
        {
          label: 'Previous · next page',
          keys: [
            [alt, '['],
            [alt, ']'],
          ],
        },
        { label: 'Full window', keys: [['\\']] },
        { label: 'Move without snapping', keys: [[alt, 'drag']] },
        { label: 'Linked card', keys: [[alt, '←↑→↓']] },
      ],
    },
    {
      title: 'Navigate',
      items: [
        { label: 'Next · previous card', keys: [['.'], [',']] },
        { label: 'Follow link out · in', keys: [['>'], ['<']] },
        { label: 'Jump to card', keys: [['J']] },
        { label: 'Pin · unpin card', keys: [['X']] },
        { label: 'Jump to pinned card', keys: [['1–9']] },
        { label: 'Done · reopen', keys: [['D']] },
        { label: 'Done, then next unfinished', keys: [['⇧', 'D']] },
      ],
    },
    {
      title: 'Arrange selection',
      items: [
        {
          label: 'Align left · center · right',
          keys: [
            [alt, 'A'],
            [alt, 'H'],
            [alt, 'D'],
          ],
        },
        {
          label: 'Align top · middle · bottom',
          keys: [
            [alt, 'W'],
            [alt, 'V'],
            [alt, 'S'],
          ],
        },
        {
          label: 'Distribute across · down',
          keys: [
            [alt, '⇧', 'H'],
            [alt, '⇧', 'V'],
          ],
        },
        { label: 'Tidy up', keys: [[alt, 'T']] },
      ],
    },
    {
      title: 'Run & present',
      items: [
        { label: 'Run · pause', keys: [['R']] },
        { label: 'Present as slides', keys: [['⇧', 'P']] },
        { label: 'Next · previous slide', keys: [['→'], ['←']] },
        { label: 'Jump to slide', keys: [['1–9']] },
        { label: 'All slides', keys: [['O']] },
        { label: 'Presenter view', keys: [['P']] },
        { label: 'Laser pointer', keys: [['K']] },
        { label: 'Blank screen', keys: [['B']] },
        { label: 'Full screen', keys: [['F']] },
        { label: 'End presentation', keys: [['Esc']] },
      ],
    },
  ];
}

export const BOARD_TIPS = [
  'Drag a card from anywhere; double-click or press Enter to edit it.',
  'Start typing on a selected text card to edit it; pin cards with X and jump back with 1–9.',
  'Rest the mouse on a rail or toolbar button that has a menu and it opens; click to keep it open.',
  'Click a + knob for a linked card, or drag it onto another card to connect.',
  'Drop cards on a section to group them; moving the section moves them all.',
  'Right-click a card, link or the empty board for every action it has.',
  `Canvas and connection settings (${shortcutFor('Board settings')}) are yours alone; everything on the board is shared live.`,
  'Present turns sections into slides; rest the pointer on a button to preview what it opens.',
];
