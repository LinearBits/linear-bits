/**
 * Supabase Studio chrome micro-polish primitives:
 * - `KeyboardShortcut`: Mac/Win platform-aware keycaps (`pill`, `keycaps`, `inline`)
 * - `InfoTooltip`: accessible toggletip (`HelpCircle` trigger opening on hover, focus, or click)
 * - `LoadingLine`: ultra-thin hairline top-edge refresh indicator
 * - `ShadowScrollArea`: scrollable panel with automatic top/bottom scroll-affordance shadows.
 */
import { HelpCircleIcon } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import { focusRing } from './typography';
import { useAnchoredPopover } from './useAnchoredPopover';

/* ── KeyboardShortcut ── */

function getIsMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (navigator.userAgent?.includes('Mac')) return true;
  if (navigator.platform) {
    return navigator.platform.startsWith('Mac') || navigator.platform === 'iPhone';
  }
  return false;
}

const KEY_SYMBOLS: Record<string, string | ((isMac: boolean) => string)> = {
  Meta: (isMac) => (isMac ? '⌘' : 'Ctrl'),
  Mod: (isMac) => (isMac ? '⌘' : 'Ctrl'),
  Alt: (isMac) => (isMac ? '⌥' : 'Alt'),
  Shift: '⇧',
  Enter: '↵',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Esc: 'Esc',
  Escape: 'Esc',
  Tab: 'Tab',
};

function resolveKeyLabel(key: string, isMac: boolean): string {
  const mapped = KEY_SYMBOLS[key];
  const resolved = typeof mapped === 'function' ? mapped(isMac) : (mapped ?? key);
  return resolved.length === 1 ? resolved.toUpperCase() : resolved;
}

const subscribeNoop = () => () => undefined;

export interface KeyboardShortcutProps {
  readonly keys: readonly string[];
  readonly variant?: 'pill' | 'keycaps' | 'inline' | undefined;
  /**
   * Render `keys` exactly as given. Use when the labels were already resolved for a
   * platform (e.g. by `formatShortcutKeys`) so `Shift`/`Alt` are not re-mapped.
   */
  readonly preformatted?: boolean | undefined;
  readonly className?: string | undefined;
}

export function KeyboardShortcut({
  keys,
  variant = 'pill',
  preformatted = false,
  className,
}: KeyboardShortcutProps) {
  const isMac = useSyncExternalStore(subscribeNoop, getIsMac, () => null);
  const pendingPlatform =
    !preformatted && isMac === null && keys.some((k) => typeof KEY_SYMBOLS[k] === 'function');
  const resolved = preformatted ? [...keys] : keys.map((k) => resolveKeyLabel(k, isMac ?? false));

  if (variant === 'keycaps') {
    return (
      <span
        data-slot="keyboard-shortcut"
        className={cn(
          'hidden shrink-0 items-center gap-0.5 sm:inline-flex pointer-coarse:hidden',
          pendingPlatform && 'invisible',
          className,
        )}
      >
        {resolved.map((label, index) => (
          <kbd
            key={`${label}-${index}`}
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-[3px] border border-edge bg-panel2 px-1 font-mono text-[12px] font-medium leading-none text-ink2"
          >
            {label}
          </kbd>
        ))}
      </span>
    );
  }

  const joined =
    resolved.length <= 1
      ? resolved.join('')
      : resolved.every((k) => k.length === 1)
        ? resolved.join('')
        : resolved.join(' ');

  return (
    <kbd
      data-slot="keyboard-shortcut"
      className={cn(
        'hidden shrink-0 whitespace-nowrap font-mono sm:inline-flex pointer-coarse:hidden',
        pendingPlatform && 'invisible',
        variant === 'pill'
          ? 'items-center rounded-[4px] border border-edge bg-panel2/80 px-1.5 py-0.5 text-[12px] font-medium leading-none tracking-tight text-ink3'
          : 'items-baseline text-[12px] leading-[inherit] text-ink3',
        className,
      )}
    >
      {joined}
    </kbd>
  );
}

/* ── InfoTooltip (accessible toggletip) ── */

export interface InfoTooltipProps {
  readonly children: ReactNode;
  readonly label?: string | undefined;
  readonly align?: 'left' | 'right' | 'center' | undefined;
  readonly placement?: 'above' | 'below' | undefined;
  readonly className?: string | undefined;
}

export function InfoTooltip({
  children,
  label = 'More information',
  align = 'center',
  placement = 'above',
  className,
}: InfoTooltipProps) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const open = pinned || hovered;
  const tipId = useId();
  const closeAll = () => {
    setPinned(false);
    setHovered(false);
  };
  const { anchorRef, panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: closeAll,
    align,
    placement,
    panelWidth: 240,
    gap: 6,
  });

  return (
    <>
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? tipId : undefined}
        onClick={() => {
          setPinned((prev) => {
            const next = !prev;
            if (!next) setHovered(false);
            return next;
          });
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={(e) => {
          if (!panelRef.current?.contains(e.relatedTarget as Node | null)) {
            closeAll();
          }
        }}
        className={cn(
          focusRing,
          'inline-grid size-4 shrink-0 place-items-center rounded-full text-ink3 transition-colors hover:text-ink pointer-coarse:size-8',
          className,
        )}
      >
        <HelpCircleIcon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              id={tipId}
              role="tooltip"
              style={panelStyle}
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              className="fixed z-[var(--z-popover,400)] w-60 rounded-[var(--radius)] border border-edge bg-panel px-2.5 py-2 text-xs leading-relaxed text-ink2 shadow-lg"
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/* ── LoadingLine ── */

export interface LoadingLineProps {
  readonly loading: boolean;
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

/** Ultra-thin 2px accent progress hairline along the top edge of headers, panels, or tables. */
export function LoadingLine({ loading, label = 'Loading', className }: LoadingLineProps) {
  return (
    <div
      data-slot="loading-line"
      role={loading ? 'progressbar' : undefined}
      aria-label={loading ? label : undefined}
      aria-busy={loading || undefined}
      className={cn(
        'pointer-events-none relative h-[2px] w-full overflow-hidden bg-transparent',
        className,
      )}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="block h-full w-full bg-gradient-to-r from-transparent via-accent to-transparent animate-loading-line motion-reduce:animate-none"
        />
      ) : null}
    </div>
  );
}

/* ── ShadowScrollArea ── */

export interface ShadowScrollAreaProps extends HTMLAttributes<HTMLDivElement> {
  readonly viewportClassName?: string | undefined;
}

/**
 * Scrollable container that renders subtle top/bottom edge shadows only when
 * additional content sits offscreen, without adding layout shift or scroll lag.
 */
export const ShadowScrollArea = forwardRef<HTMLDivElement, ShadowScrollAreaProps>(
  function ShadowScrollArea({ className, viewportClassName, children, ...props }, ref) {
    const innerRef = useRef<HTMLDivElement>(null);
    const [edges, setEdges] = useState({ top: false, bottom: false });

    const measure = useCallback(() => {
      const el = innerRef.current;
      if (!el) return;
      const top = el.scrollTop > 2;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
      setEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    }, []);

    useEffect(() => {
      const el = innerRef.current;
      if (!el) return undefined;
      measure();
      el.addEventListener('scroll', measure, { passive: true });
      // The viewport keeps its size while content grows or shrinks, so watch the children too.
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      const observeChildren = () => {
        if (!ro) return;
        ro.disconnect();
        ro.observe(el);
        for (const child of Array.from(el.children)) ro.observe(child);
      };
      observeChildren();
      const mo =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver(() => {
              observeChildren();
              measure();
            })
          : null;
      mo?.observe(el, { childList: true });
      return () => {
        el.removeEventListener('scroll', measure);
        ro?.disconnect();
        mo?.disconnect();
      };
    }, [measure]);

    return (
      <div
        ref={ref}
        data-slot="shadow-scroll-area"
        data-more-start={edges.top ? 'true' : undefined}
        data-more-end={edges.bottom ? 'true' : undefined}
        className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden', className)}
        {...props}
      >
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 z-10 h-3 bg-gradient-to-b from-[color:color-mix(in_srgb,var(--bg)_72%,transparent)] to-transparent transition-opacity duration-150',
            edges.top ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div
          ref={innerRef}
          className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', viewportClassName)}
        >
          {children}
        </div>
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 z-10 h-3 bg-gradient-to-t from-[color:color-mix(in_srgb,var(--bg)_72%,transparent)] to-transparent transition-opacity duration-150',
            edges.bottom ? 'opacity-100' : 'opacity-0',
          )}
        />
      </div>
    );
  },
);
