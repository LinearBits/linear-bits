import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { cn } from '@/lib/utils/cn';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';

export type RunMenuItemEntry = {
  kind: 'action' | 'radio';
  id: string;
  /** Visible text. */
  label: string;
  /** Accessible name when it must differ from the visible text. */
  ariaLabel?: string | undefined;
  hint?: string | undefined;
  icon?: ReactNode | undefined;
  kbd?: string | undefined;
  checked?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Paints the row in the danger/attention tone (e.g. Stop suite). */
  tone?: 'attention' | undefined;
  /** Nested under the row above it (a drill inside its workspace). */
  indent?: boolean | undefined;
  /**
   * The viewer's plan holds this action: the row keeps its glyph, wears the
   * small Pro lock and stays selectable (its `onSelect` opens the prompt).
   */
  locked?: boolean | undefined;
  onSelect: () => void;
};

export type RunMenuEntry =
  | { kind: 'separator'; id: string }
  | { kind: 'group'; id: string; label: string }
  | RunMenuItemEntry;

/** A labelled `role="group"` or a rule — what the flat entry list actually means. */
type MenuBlock =
  | { kind: 'separator'; id: string }
  | { kind: 'group'; id: string; label?: string | undefined; items: RunMenuItemEntry[] };

/**
 * Disabled rows stay in the arrow-key walk (they are `aria-disabled`, not
 * `disabled`). Skipping them hid the row AND its reason — the only place that
 * says why Debug is unavailable in this language is the hint on the row itself.
 */
const ITEM_SELECTOR = '[role="menuitem"],[role="menuitemradio"]';

const CHECKED_SELECTOR = '[role="menuitemradio"][aria-checked="true"]:not([aria-disabled="true"])';

/* The row sizes its glyph as a direct child (`.tal-run__menu-item-icon > svg`);
   the lock wrapper sits in between, so it carries that size down itself. */
const LOCKED_GLYPH_SIZE = '[&>svg:first-child]:h-[1.05em] [&>svg:first-child]:w-[1.05em]';

/**
 * `role="menu"` only admits menuitem/group/separator children, so the flat entry
 * list is folded into real groups: a `group` entry opens one, a `separator`
 * closes it. Items that arrive before any heading get an unlabelled group.
 */
function toBlocks(entries: RunMenuEntry[]): MenuBlock[] {
  const blocks: MenuBlock[] = [];
  let current: Extract<MenuBlock, { kind: 'group' }> | null = null;
  for (const entry of entries) {
    if (entry.kind === 'separator') {
      blocks.push({ kind: 'separator', id: entry.id });
      current = null;
      continue;
    }
    if (entry.kind === 'group') {
      current = { kind: 'group', id: entry.id, label: entry.label, items: [] };
      blocks.push(current);
      continue;
    }
    if (!current) {
      current = { kind: 'group', id: `${entry.id}-group`, items: [] };
      blocks.push(current);
    }
    current.items.push(entry);
  }
  // Entries are assembled conditionally (a hidden Debug row, a suite with no
  // cases), so a rule can be left with nothing on one side of it.
  const kept = blocks.filter((block) => block.kind === 'separator' || block.items.length > 0);
  return kept.filter(
    (block, index) =>
      block.kind !== 'separator' ||
      (index > 0 && index < kept.length - 1 && kept[index - 1]?.kind !== 'separator'),
  );
}

/**
 * The Run toolbar's dropdown: an icon trigger plus a portalled `role="menu"`.
 *
 * Portalled because every ancestor the trigger can sit in — the launch group, the
 * toolbar's own `overflow: auto` — would clip an absolutely-positioned panel.
 * Escape is handled in the capture phase and stopped, so dismissing the menu never
 * also drops the panel out of focus mode (the same contract `ToolbarPopover` keeps).
 *
 * Rows carry a roving `tabindex` and focus follows the pointer, so the keyboard
 * cursor and the hovered row are always the same row — the panel opens with focus
 * moved programmatically, which `:focus-visible` would not paint.
 */
export function RunMenuButton({
  label,
  entries,
  triggerClassName,
}: {
  /** Accessible name of the trigger. */
  label: string;
  entries: RunMenuEntry[];
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const blocks = useMemo(() => toBlocks(entries), [entries]);
  const { panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    anchorRef: triggerRef,
    align: 'left',
    placement: 'below',
    gap: 5,
  });

  const closeAndRefocus = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // Move focus into the menu on open so the arrow keys have somewhere to start.
  // Prefer the checked row: that is where the reader already is.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const target =
      panel?.querySelector<HTMLElement>(CHECKED_SELECTOR) ??
      panel?.querySelector<HTMLElement>(ITEM_SELECTOR);
    target?.focus();
  }, [open, panelRef]);

  // Capture phase + stopPropagation: the panel root's Escape handler exits focus
  // mode, and one keypress must not do both.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeAndRefocus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [closeAndRefocus, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open, panelRef]);

  // Every key this menu consumes is prevented: the workspace binds bare letters
  // (f, c, ?, [, ]) globally and only bails on `defaultPrevented`.
  const onMenuKeyDown = (event: React.KeyboardEvent) => {
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? []);
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const focusAt = (next: number) => {
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    };
    if (event.key === 'ArrowDown') focusAt(index + 1);
    else if (event.key === 'ArrowUp') focusAt(index - 1);
    else if (event.key === 'Home') focusAt(0);
    else if (event.key === 'End') focusAt(items.length - 1);
    else if (event.key === 'Tab') {
      event.preventDefault();
      closeAndRefocus();
    }
  };

  const renderItem = (entry: RunMenuItemEntry) => {
    const radio = entry.kind === 'radio';
    const checked = radio && entry.checked === true;
    return (
      <button
        key={entry.id}
        type="button"
        role={radio ? 'menuitemradio' : 'menuitem'}
        tabIndex={-1}
        className="tal-run__menu-item"
        data-indent={entry.indent ? true : undefined}
        data-tone={entry.tone}
        data-checked={radio ? entry.checked === true : undefined}
        aria-label={`${entry.ariaLabel ?? entry.label}${entry.locked ? PRO_LOCK_SR_SUFFIX : ''}`}
        aria-disabled={entry.disabled ? true : undefined}
        {...(radio ? { 'aria-checked': entry.checked === true } : {})}
        // preventScroll: focusing a row that is only half in view would otherwise
        // scroll the panel out from under the pointer that just entered it.
        onPointerEnter={(event) => event.currentTarget.focus({ preventScroll: true })}
        onClick={() => {
          if (entry.disabled) return;
          entry.onSelect();
          closeAndRefocus();
        }}
      >
        <span className="tal-run__menu-item-icon" aria-hidden>
          <ProLockGlyph locked={entry.locked} className={LOCKED_GLYPH_SIZE}>
            {entry.icon}
          </ProLockGlyph>
        </span>
        <span className="tal-run__menu-item-copy">
          <span className="tal-run__menu-item-label">{entry.label}</span>
          {entry.hint ? <small>{entry.hint}</small> : null}
        </span>
        <span className="tal-run__menu-item-trail" aria-hidden>
          {entry.kbd ? <kbd>{entry.kbd}</kbd> : null}
          {checked ? <CheckIcon className="tal-run__menu-check" /> : null}
        </span>
      </button>
    );
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className={cn(
          'tal-run__menu-trigger',
          open && 'tal-run__menu-trigger--open',
          triggerClassName,
        )}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <ChevronDownIcon className="h-3 w-3" aria-hidden />
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={menuId}
              role="menu"
              aria-label={label}
              className="tal-run__menu"
              style={panelStyle}
              /* Clicking the panel's own padding would otherwise drop focus to
                 the body, and the arrow keys with it. */
              tabIndex={-1}
              onKeyDown={onMenuKeyDown}
            >
              {blocks.map((block) =>
                block.kind === 'separator' ? (
                  <hr key={block.id} role="separator" className="tal-run__menu-rule" />
                ) : (
                  <div
                    key={block.id}
                    role="group"
                    {...(block.label ? { 'aria-label': block.label } : {})}
                    className="tal-run__menu-section"
                  >
                    {block.label ? (
                      <span className="tal-run__menu-group" aria-hidden>
                        {block.label}
                      </span>
                    ) : null}
                    {block.items.map(renderItem)}
                  </div>
                ),
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
