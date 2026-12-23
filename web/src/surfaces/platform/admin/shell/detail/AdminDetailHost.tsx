import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { ChevronDownIcon, ChevronUpIcon, PanelRightCloseIcon } from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { useEscape, useFocusTrap } from '@admin/shell/overlays';
import { AdminDetailContext, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';

const WIDTH_KEY = 'admin.detail.width';
const MIN_WIDTH = 288;
const MAX_WIDTH = 640;
const DEFAULT_WIDTH = 384;
const DRAWER_QUERY = '(max-width: 63.999rem)';

function widthLimit() {
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.floor(window.innerWidth * 0.45)));
}

function readWidth(): number {
  try {
    const stored = Number(window.localStorage.getItem(WIDTH_KEY));
    if (Number.isFinite(stored) && stored >= MIN_WIDTH && stored <= MAX_WIDTH) return stored;
  } catch {
    // Storage blocked: the default width is fine.
  }
  return DEFAULT_WIDTH;
}

/**
 * The console's one right-hand details sidebar.
 *
 * Every table row a module lists opens here: a docked column beside the module
 * on wide screens (the list stays readable and clickable, so the next row is one
 * click away), and a full-height drawer over the content below `lg`. Modules do
 * not own the column — they hand the host a spec and the host renders it, so the
 * sidebar sits in the same place, at the same width, with the same keyboard
 * contract on every screen.
 *
 * Tables inside a modal (Sheet, Dialog) are out of reach of the docked column —
 * it would open behind the scrim — so the overlays mount `AdminDetailSuppress`
 * and such tables fall back to their own behaviour.
 */
export function AdminDetailHost({
  resetKey,
  children,
}: {
  /** Closing on navigation: a record from the last module is never left open. */
  resetKey: string;
  children: ReactNode;
}) {
  const [spec, setSpec] = useState<AdminDetailSpec | null>(null);
  const close = useCallback(() => setSpec(null), []);
  const open = useCallback((next: AdminDetailSpec) => setSpec(next), []);

  // Only a change of route clears the sidebar: on first mount this effect runs
  // after the children's, and would wipe a record a module opened from its URL.
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    setSpec(null);
  }, [resetKey]);

  const value = useMemo(() => ({ spec, open, close }), [close, open, spec]);

  return (
    <AdminDetailContext.Provider value={value}>
      <div className="flex h-full min-h-0 min-w-0">
        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
        {spec ? <AdminDetailSidebar spec={spec} onClose={close} /> : null}
      </div>
    </AdminDetailContext.Provider>
  );
}

function AdminDetailSidebar({ spec, onClose }: { spec: AdminDetailSpec; onClose: () => void }) {
  const titleId = useId();
  const [preferredWidth, setWidth] = useState(readWidth);
  const [maxWidth, setMaxWidth] = useState(widthLimit);
  const width = Math.min(preferredWidth, maxWidth);
  const panelRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [drawer, setDrawer] = useState(() => window.matchMedia?.(DRAWER_QUERY).matches ?? false);
  useEffect(() => {
    const onResize = () => {
      setMaxWidth(widthLimit());
      setDrawer(window.matchMedia?.(DRAWER_QUERY).matches ?? false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useFocusTrap(drawer, panelRef, { initialFocusSelector: '[data-detail-close]' });
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [spec.key, spec.owner]);
  const Icon = spec.icon;
  const { onPrevious, onNext } = spec;

  // Escape in a field elsewhere on the page belongs to that field (a search
  // box clearing, a JSON editor's own guard), not to the sidebar.
  useEscape(true, onClose, (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    const editable =
      target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
    return editable && !target.closest('.admin-detail-sidebar');
  });

  // J/K walk the list without leaving the keyboard; fields keep their keys.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
          target.closest('[role="menu"], [role="listbox"]'))
      ) {
        return;
      }
      // Anything layered above the sidebar (a modal, a popover, a menu) owns
      // the keyboard, even when focus has fallen back to the page behind it.
      if (document.querySelector('[aria-modal="true"]:not(.admin-detail-sidebar), .admin-popover'))
        return;
      if (event.key === 'j' && onNext) {
        event.preventDefault();
        onNext();
      } else if (event.key === 'k' && onPrevious) {
        event.preventDefault();
        onPrevious();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onNext, onPrevious]);

  const resizeCleanupRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      resizeCleanupRef.current?.();
      resizeCleanupRef.current = null;
    },
    [],
  );

  const commitWidth = (value: number) => {
    const next = Math.min(maxWidth, Math.max(MIN_WIDTH, Math.round(value)));
    setWidth(next);
    try {
      window.localStorage.setItem(WIDTH_KEY, String(next));
    } catch {
      // Storage can be blocked.
    }
  };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    resizeCleanupRef.current?.();
    const startX = event.clientX;
    const startWidth = width;
    let latest = startWidth;
    let frame = 0;
    const onMove = (move: PointerEvent) => {
      latest = Math.min(maxWidth, Math.max(MIN_WIDTH, startWidth + (startX - move.clientX)));
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setWidth(latest);
      });
    };
    const cleanup = () => {
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (resizeCleanupRef.current === cleanup) resizeCleanupRef.current = null;
    };
    const onUp = () => {
      cleanup();
      commitWidth(latest);
    };
    resizeCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const navButton =
    'grid size-8 lg:size-7 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]';

  return (
    <>
      {/* Below lg the sidebar floats over the module; the scrim closes it. */}
      <div
        aria-hidden="true"
        onPointerDown={onClose}
        className="admin-detail-scrim fixed inset-0 z-[60] bg-[color:color-mix(in_srgb,var(--bg)_55%,transparent)] lg:hidden"
      />
      <aside
        ref={panelRef}
        role={drawer ? 'dialog' : undefined}
        aria-modal={drawer || undefined}
        aria-labelledby={titleId}
        data-testid="admin-detail-sidebar"
        style={{ ['--admin-detail-width' as string]: `${width}px` }}
        className={cn(
          'admin-detail-sidebar fixed inset-y-0 right-0 z-[61] flex w-[min(94vw,26rem)] flex-col border-l border-border-default bg-studio shadow-xl',
          'lg:relative lg:inset-auto lg:z-auto lg:w-[var(--admin-detail-width)] lg:max-w-[45vw] lg:shrink-0 lg:shadow-none',
        )}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize details"
          tabIndex={0}
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={maxWidth}
          aria-valuenow={Math.round(width)}
          aria-valuetext={`${Math.round(width)} pixels`}
          title="Resize details · Double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => commitWidth(DEFAULT_WIDTH)}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const step = event.shiftKey ? 48 : 16;
            switch (event.key) {
              case 'ArrowLeft':
                commitWidth(width + step);
                break;
              case 'ArrowRight':
                commitWidth(width - step);
                break;
              case 'Home':
                commitWidth(MIN_WIDTH);
                break;
              case 'End':
                commitWidth(maxWidth);
                break;
              default:
                return;
            }
            event.preventDefault();
          }}
          className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none lg:block focus-visible:outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px hover:after:bg-accent focus-visible:after:bg-accent"
        />
        <header className="max-h-[40%] shrink-0 overflow-y-auto border-b border-border-default bg-surface-100 px-3.5 py-3">
          <div className="mb-1.5 flex items-center gap-2">
            {Icon ? (
              <span className="grid size-6 shrink-0 place-items-center rounded-[var(--radius)] border border-border-default bg-surface-75 text-foreground-light">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : null}
            <p className="min-w-0 flex-1 heading-meta text-[10px] tabular-nums text-foreground-lighter">
              Details{spec.position ? ` · ${spec.position}` : ''}
            </p>
            <div className="flex shrink-0 items-center gap-0.5">
              {onPrevious || onNext ? (
                <>
                  <button
                    tabIndex={!onPrevious ? -1 : 0}
                    type="button"
                    className={navButton}
                    onClick={onPrevious}
                    disabled={!onPrevious}
                    aria-label="Previous record"
                    title="Previous (K)"
                  >
                    <ChevronUpIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    tabIndex={!onNext ? -1 : 0}
                    type="button"
                    className={navButton}
                    onClick={onNext}
                    disabled={!onNext}
                    aria-label="Next record"
                    title="Next (J)"
                  >
                    <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                className={navButton}
                onClick={onClose}
                aria-label="Close details"
                title="Close (Esc)"
                data-detail-close
              >
                <PanelRightCloseIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <h2
            id={titleId}
            className="[overflow-wrap:anywhere] text-base font-semibold leading-snug tracking-tight text-ink"
          >
            {spec.title}
          </h2>
          {spec.subtitle ? (
            <p className="mt-0.5 [overflow-wrap:anywhere] text-xs text-ink3">{spec.subtitle}</p>
          ) : null}
          {spec.badges ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">{spec.badges}</div>
          ) : null}
        </header>
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          {spec.body}
        </div>
        {spec.actions ? (
          <footer className="flex max-h-[30%] shrink-0 overflow-y-auto flex-wrap items-center justify-end gap-2 border-t border-border-default bg-surface-75 px-3.5 py-2.5">
            {spec.actions}
          </footer>
        ) : null}
      </aside>
    </>
  );
}

/** A label/value pair as the sidebar lays it out. */
export type AdminDetailField = {
  label: ReactNode;
  value: ReactNode;
  /** Spans both columns — long text, lists. */
  wide?: boolean;
};

/** The sidebar's standard body: a titled group of label/value rows. */
export function AdminDetailSection({
  title,
  fields,
  children,
  className,
}: {
  title?: ReactNode;
  fields?: readonly AdminDetailField[];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('mb-4 last:mb-0', className)}>
      {title ? (
        <h3 className="mb-1.5 heading-meta text-[10px] text-foreground-lighter">{title}</h3>
      ) : null}
      {fields && fields.length > 0 ? (
        <dl className="grid grid-cols-[38%_minmax(0,1fr)] [overflow-wrap:anywhere] overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100">
          {fields.map((field, index) => (
            <div
              key={index}
              className={cn(
                'contents [&>*]:border-b [&>*]:border-border-muted [&:last-child>*]:border-b-0',
              )}
            >
              <dt
                className={cn(
                  'bg-surface-75 px-2.5 py-1.5 text-[11px] font-medium text-foreground-lighter',
                  field.wide && 'col-span-2 pb-0.5',
                )}
              >
                {field.label}
              </dt>
              <dd
                className={cn(
                  'min-w-0 break-words px-2.5 py-1.5 text-xs text-ink',
                  field.wide && 'col-span-2 pt-0',
                )}
              >
                {isEmptyValue(field.value) ? <span className="text-ink3">—</span> : field.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
    </section>
  );
}

function isEmptyValue(value: ReactNode): boolean {
  return value === null || value === undefined || value === '' || value === false;
}
