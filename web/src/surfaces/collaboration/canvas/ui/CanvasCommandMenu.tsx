import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeftIcon, SearchIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '../../../../shell/chromeUi';
import { useWorkspaceCanvasAdd } from '@/store/workspace';
import { nodeIcon } from '@/components/shared/nodeui/panelIcons';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { isImeComposing } from '@/lib/utils/keyboard';

export interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  keywords?: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

export interface CommandSection {
  id: string;
  label: string;
  items: CommandItem[];
  /** Only shown once the user types a query (e.g. a large catalog list). */
  searchOnly?: boolean;
}

/** Wrapper-relative anchor rect. A zero-size rect anchors to a point (cursor). */
export interface CommandAnchor {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MENU_W = 320;

/**
 * On-canvas quick-add / command popover — opened by double-clicking empty
 * canvas, the console "Add" buttons, or the `A` shortcut. Unlike a floating
 * card, it is a true anchored popover: it drops an invisible zero-size marker
 * at the click/trigger rect and positions itself right beside it (flipping and
 * clamping to the viewport), portalled to <body>. Lists panels + effects (from
 * `canvasAdd`) plus host-supplied sections (canvas actions, catalog problems).
 * Fully keyboard-navigable.
 */
export function CanvasCommandMenu({
  anchor,
  flow,
  extraSections = [],
  onClose,
  hideEffects = false,
  align = 'left',
  placeholder = 'Add a panel, effect, or run an action…',
}: {
  /** Wrapper-relative anchor rect (marker sits here; popover opens beside it). */
  anchor: CommandAnchor;
  /** Flow-space point where new nodes should land. */
  flow: { x: number; y: number };
  extraSections?: CommandSection[];
  onClose: () => void;
  /** Skip playback-effect items (e.g. the interview console has no player). */
  hideEffects?: boolean;
  align?: 'left' | 'right' | 'center';
  placeholder?: string;
}) {
  const canvasAdd = useWorkspaceCanvasAdd();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const listboxId = useId();
  const optionId = (index: number) => `${listboxId}-option-${index}`;

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open: true,
    onClose,
    align,
    panelWidth: MENU_W,
    anchorRef: markerRef,
    gap: 8,
  });

  useEffect(() => {
    // Restore focus to the trigger (Add button / prior element) on close so the
    // dialog doesn't drop focus to <body> and lose keyboard/SR context.
    const prevFocused = document.activeElement as HTMLElement | null;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(id);
      prevFocused?.focus?.();
    };
  }, []);

  const sections = useMemo<CommandSection[]>(() => {
    const panelItems: CommandItem[] = (canvasAdd?.addableKinds ?? []).map((k) => ({
      id: `panel:${k.id}`,
      label: k.title,
      icon: nodeIcon(k.id),
      keywords: k.id,
      onSelect: () => canvasAdd?.onAddKind(k.id, flow),
    }));
    const effectItems: CommandItem[] = hideEffects
      ? []
      : (canvasAdd?.addableEffects ?? []).map((e) => ({
          id: `effect:${e.id}`,
          label: e.title,
          hint: 'Playback effect',
          icon: <SparklesIcon className="h-3.5 w-3.5 text-accent" />,
          keywords: `${e.id} effect playback`,
          onSelect: () => canvasAdd?.onAddEffect?.(e.id, flow),
        }));
    return [
      ...extraSections,
      ...(panelItems.length ? [{ id: 'panels', label: 'Panels', items: panelItems }] : []),
      ...(effectItems.length ? [{ id: 'effects', label: 'Effects', items: effectItems }] : []),
    ];
  }, [canvasAdd, flow, extraSections, hideEffects]);

  const filtered = useMemo<CommandSection[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections.filter((s) => !s.searchOnly);
    return sections
      .map((s) => ({
        ...s,
        items: s.items
          .filter((it) =>
            `${it.label} ${it.hint ?? ''} ${it.keywords ?? ''}`.toLowerCase().includes(q),
          )
          // Cap large catalog sections so search stays snappy.
          .slice(0, s.searchOnly ? 8 : 100),
      }))
      .filter((s) => s.items.length > 0);
  }, [sections, query]);

  // Flatten for keyboard navigation (skips disabled items).
  const flat = useMemo(() => filtered.flatMap((s) => s.items), [filtered]);
  useEffect(() => {
    setActive(0);
  }, [query]);

  const run = (item: CommandItem | undefined) => {
    if (!item || item.disabled) return;
    item.onSelect();
    onClose();
  };

  const move = (delta: number) => {
    if (!flat.length) return;
    setActive((a) => {
      let next = a;
      for (let i = 0; i < flat.length; i++) {
        next = (next + delta + flat.length) % flat.length;
        if (!flat[next]?.disabled) break;
      }
      return next;
    });
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-index="${active}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [active]);

  let idx = -1;
  return (
    <>
      <span
        ref={markerRef}
        aria-hidden
        className="pointer-events-none absolute"
        style={{ left: anchor.x, top: anchor.y, width: anchor.w, height: anchor.h }}
      />
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Add to canvas"
            style={panelStyle}
            className={cn(
              'canvas-command nodrag nowheel nopan fixed z-[80] flex max-h-[min(60vh,440px)] w-[320px] flex-col overflow-hidden rounded-lg border border-border-overlay bg-overlay shadow-theme-xl animate-auth-popover-in',
              !pos && 'invisible',
            )}
          >
            <div className="flex items-center gap-2 border-b border-border-default px-2.5 py-2">
              <SearchIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    move(1);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    move(-1);
                  } else if (e.key === 'Enter' && !isImeComposing(e)) {
                    e.preventDefault();
                    run(flat[active]);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onClose();
                  }
                }}
                placeholder={placeholder}
                role="combobox"
                aria-autocomplete="list"
                aria-controls={listboxId}
                aria-expanded="true"
                {...(flat.length ? { 'aria-activedescendant': optionId(active) } : {})}
                aria-label="Search canvas commands"
                className={cn(
                  'w-full min-w-0 bg-transparent text-ink outline-none placeholder:text-ink3',
                  chromeText.sm,
                )}
              />
            </div>

            <div className="sr-only" aria-live="polite">
              {flat.length} {flat.length === 1 ? 'result' : 'results'}
            </div>

            <div
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label="Canvas commands"
              className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden py-1"
            >
              {filtered.length === 0 && (
                <p className={cn('px-3 py-3 text-center text-ink3', chromeText.sm)}>
                  No matches for “{query}”
                </p>
              )}
              {filtered.map((section) => (
                <div
                  key={section.id}
                  role="group"
                  aria-labelledby={`${listboxId}-${section.id}`}
                  className="canvas-command__section"
                >
                  <p
                    id={`${listboxId}-${section.id}`}
                    className={cn(
                      'px-2.5 pb-0.5 pt-1.5 font-semibold uppercase tracking-wide text-ink3',
                      chromeText['2xs'],
                    )}
                  >
                    {section.label}
                  </p>
                  {section.items.map((item) => {
                    idx += 1;
                    const i = idx;
                    return (
                      <button
                        tabIndex={item.disabled ? -1 : 0}
                        key={item.id}
                        type="button"
                        role="option"
                        id={optionId(i)}
                        aria-selected={i === active}
                        data-cmd-index={i}
                        disabled={item.disabled}
                        onPointerEnter={() => setActive(i)}
                        onClick={() => run(item)}
                        className={cn(
                          'canvas-command__item mx-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                          i === active ? 'bg-accentbg text-ink' : 'text-ink2',
                          item.danger && 'text-bad',
                          chromeText.sm,
                        )}
                      >
                        <span
                          className={cn(
                            'grid h-4 w-4 shrink-0 place-items-center',
                            i === active ? 'text-accent' : 'text-ink3',
                            item.danger && 'text-bad',
                          )}
                        >
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{item.label}</span>
                          {item.hint && (
                            <span className={cn('block truncate text-ink3', chromeText['2xs'])}>
                              {item.hint}
                            </span>
                          )}
                        </span>
                        {i === active && (
                          <CornerDownLeftIcon className="h-3 w-3 shrink-0 text-ink3" aria-hidden />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div
              className={cn(
                'flex items-center justify-between gap-2 border-t border-edge px-2.5 py-1.5 text-ink3',
                chromeText['2xs'],
              )}
            >
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-edge bg-panel2/60 px-1">↑</kbd>
                <kbd className="rounded border border-edge bg-panel2/60 px-1">↓</kbd>
                to navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border border-edge bg-panel2/60 px-1">↵</kbd>
                add
                <kbd className="ml-1 rounded border border-edge bg-panel2/60 px-1">esc</kbd>
                close
              </span>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
