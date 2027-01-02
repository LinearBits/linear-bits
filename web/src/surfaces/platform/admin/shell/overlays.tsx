/**
 * Admin overlay primitives — one side sheet, one centered dialog, one confirm.
 * Every admin form and destructive action builds on these so dismiss behavior,
 * z-order, focus, and styling stay identical across modules. Ported from the
 * interview console's overlay kit, restyled onto the admin theme tokens.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Loader2Icon, Maximize2Icon, Minimize2Icon } from 'lucide-react';
import {
  DialogShortcutHint,
  DialogTemplateToggle,
  useDialogSubmitShortcut,
} from '@linearbits/design/ui/DialogStudio';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, dangerCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { TypedConfirmField } from '@admin/shell/TypedConfirmField';
import { confirmPhrase, readableText } from '@linearbits/design/ui/confirmPhrase';
import { FOCUSABLE_SELECTOR } from '@linearbits/shared/ui/focusable';
import { AdminDetailSuppress } from '@admin/shell/detail/adminDetailContext';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import {
  OverlayHeader,
  useBodyScrollLock,
  useEscape,
  useFocusTrap,
  useOverlayShell,
  type OverlayProps,
} from './overlayShell';

export { useBodyScrollLock, useEscape, useFocusTrap };

/**
 * Right-side slide-over sheet — the primary surface for create/edit forms and
 * detail browsing. Scrim click and Escape both dismiss.
 */
export function Sheet({
  open,
  onClose,
  icon,
  title,
  description,
  accent,
  headerActions,
  tabs,
  scrollResetKey,
  bodyClassName,
  children,
  footer,
  shortcutHint,
  width = 'w-[min(96vw,34rem)]',
  sideRail,
  sideRailOpen: controlledRailOpen,
  defaultSideRailOpen = true,
  onSideRailOpenChange,
  sideRailToggleLabel = 'Templates',
  sideRailCount,
  onSubmitShortcut,
  confirmDismiss,
}: OverlayProps & { children: ReactNode }) {
  const { titleId, descriptionId, panelRef, dismiss } = useOverlayShell(
    open,
    onClose,
    confirmDismiss,
  );
  const railId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [uncontrolledRailOpen, setUncontrolledRailOpen] = useState(defaultSideRailOpen);
  useEffect(() => {
    if (scrollResetKey !== undefined && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [scrollResetKey]);
  const railOpen = controlledRailOpen ?? uncontrolledRailOpen;
  const showRail = Boolean(sideRail) && railOpen;
  const toggleRail = () => {
    const next = !railOpen;
    if (controlledRailOpen === undefined) setUncontrolledRailOpen(next);
    onSideRailOpenChange?.(next);
  };
  const handleSubmitKey = useDialogSubmitShortcut(onSubmitShortcut);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="admin-sheet-scrim fixed inset-0 z-[80] bg-[color:color-mix(in_srgb,var(--bg)_60%,transparent)] backdrop-blur-[2px] motion-safe:animate-fade-in"
      onPointerDown={dismiss}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        {...(description ? { 'aria-describedby': descriptionId } : {})}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={onSubmitShortcut ? handleSubmitKey : undefined}
        className={cn(
          'admin-sheet absolute inset-y-0 end-0 flex flex-col border-s border-border-overlay bg-overlay text-ink shadow-xl outline-none transition-[width] duration-200 motion-safe:animate-sheet-in-right motion-reduce:transition-none md:flex-row',
          showRail ? 'w-[min(96vw,64rem)]' : expanded ? 'w-[min(96vw,58rem)]' : width,
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <OverlayHeader
            {...(icon ? { icon } : {})}
            title={title}
            {...(description ? { description } : {})}
            {...(accent ? { accent } : {})}
            titleId={titleId}
            descriptionId={descriptionId}
            onClose={dismiss}
            oneLine
            actions={
              <>
                {headerActions}
                {sideRail ? (
                  <DialogTemplateToggle
                    open={railOpen}
                    onToggle={toggleRail}
                    label={sideRailToggleLabel}
                    controlsId={railId}
                    count={sideRailCount}
                  />
                ) : null}
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-pressed={expanded}
                  aria-label={expanded ? 'Compact panel width' : 'Expand panel width'}
                  title={expanded ? 'Compact panel width' : 'Expand panel width'}
                  className="hidden size-7 shrink-0 place-items-center rounded-[var(--radius)] text-foreground-lighter transition-colors hover:bg-surface-200 hover:text-ink active:scale-[0.95] sm:grid"
                >
                  {expanded ? (
                    <Minimize2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Maximize2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </>
            }
          />
          {tabs}
          <div ref={bodyRef} className={cn('min-h-0 flex-1 overflow-y-auto p-4', bodyClassName)}>
            <AdminDetailSuppress>{children}</AdminDetailSuppress>
          </div>
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-default bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {shortcutHint !== undefined ? (
                shortcutHint ? (
                  <div className="me-auto flex min-w-0 items-center gap-2">{shortcutHint}</div>
                ) : null
              ) : onSubmitShortcut ? (
                <DialogShortcutHint className="me-auto" />
              ) : null}
              {footer}
            </div>
          ) : null}
        </div>
        {showRail ? (
          <div
            id={railId}
            data-slot="admin-sheet-rail"
            className="flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-border-default md:max-h-none md:w-[20rem] md:border-s md:border-t-0"
          >
            {sideRail}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** Centered modal dialog with scrim — confirmations and small focused tasks. */
export function Dialog({
  open,
  onClose,
  icon,
  title,
  description,
  accent,
  headerActions,
  tabs,
  scrollResetKey,
  children,
  footer,
  shortcutHint,
  width = 'max-w-md',
  sideRail,
  sideRailOpen: controlledRailOpen,
  defaultSideRailOpen = true,
  onSideRailOpenChange,
  sideRailToggleLabel = 'Templates',
  sideRailCount,
  onSubmitShortcut,
  confirmDismiss,
}: OverlayProps) {
  const { titleId, descriptionId, panelRef, dismiss } = useOverlayShell(
    open,
    onClose,
    confirmDismiss,
  );
  const railId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [uncontrolledRailOpen, setUncontrolledRailOpen] = useState(defaultSideRailOpen);
  useEffect(() => {
    if (scrollResetKey !== undefined && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [scrollResetKey]);
  const railOpen = controlledRailOpen ?? uncontrolledRailOpen;
  const showRail = Boolean(sideRail) && railOpen;
  const toggleRail = () => {
    const next = !railOpen;
    if (controlledRailOpen === undefined) setUncontrolledRailOpen(next);
    onSideRailOpenChange?.(next);
  };
  const handleSubmitKey = useDialogSubmitShortcut(onSubmitShortcut);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="admin-dialog-scrim fixed inset-0 z-[85] flex items-center justify-center bg-[color:color-mix(in_srgb,var(--bg)_70%,transparent)] p-2 backdrop-blur-sm motion-safe:animate-fade-in sm:p-4"
      onPointerDown={dismiss}
    >
      {/* `aria-labelledby` alone names WHICH action is being confirmed; without
          the description a refund's amount and a GDPR erasure's scope — the
          whole cost of pressing Confirm — are never announced. */}
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        {...(description ? { 'aria-describedby': descriptionId } : {})}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={onSubmitShortcut ? handleSubmitKey : undefined}
        className={cn(
          'admin-dialog flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[var(--radius)] border border-border-overlay bg-overlay text-ink shadow-xl outline-none motion-safe:animate-dialog-in md:flex-row',
          showRail ? 'max-w-[64rem]' : width,
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <OverlayHeader
            {...(icon ? { icon } : {})}
            title={title}
            {...(description ? { description } : {})}
            {...(accent ? { accent } : {})}
            titleId={titleId}
            descriptionId={descriptionId}
            onClose={dismiss}
            actions={
              <>
                {headerActions}
                {sideRail ? (
                  <DialogTemplateToggle
                    open={railOpen}
                    onToggle={toggleRail}
                    label={sideRailToggleLabel}
                    controlsId={railId}
                    count={sideRailCount}
                  />
                ) : null}
              </>
            }
          />
          {tabs}
          {children ? (
            <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto p-4">
              <AdminDetailSuppress>{children}</AdminDetailSuppress>
            </div>
          ) : null}
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-default bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {shortcutHint !== undefined ? (
                shortcutHint ? (
                  <div className="me-auto flex min-w-0 items-center gap-2">{shortcutHint}</div>
                ) : null
              ) : onSubmitShortcut ? (
                <DialogShortcutHint className="me-auto" />
              ) : null}
              {footer}
            </div>
          ) : null}
        </div>
        {showRail ? (
          <div
            id={railId}
            data-slot="admin-dialog-rail"
            className="flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-border-default md:max-h-none md:w-[20rem] md:border-s md:border-t-0"
          >
            {sideRail}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function Popover({
  open,
  onClose,
  anchorRef,
  label,
  children,
  role = 'dialog',
  align = 'end',
  className,
  container,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  label: string;
  children: ReactNode;
  role?: 'dialog' | 'menu';
  align?: 'start' | 'end';
  className?: string;
  /**
   * Where the panel is portalled (default `document.body`). An anchor inside an
   * `aria-modal` dialog passes the dialog, or assistive tech hides the panel.
   */
  container?: Element | null;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const anchorRect = anchor.getBoundingClientRect();
    const gap = 6;
    const edge = 8;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const desiredLeft = align === 'end' ? anchorRect.right - width : anchorRect.left;
    const left = Math.min(
      Math.max(edge, desiredLeft),
      Math.max(edge, window.innerWidth - width - edge),
    );
    const below = anchorRect.bottom + gap;
    const top =
      below + height <= window.innerHeight - edge
        ? below
        : Math.max(edge, anchorRect.top - height - gap);
    setStyle({ left, top, visibility: 'visible' });
  }, [align, anchorRef]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    // Capture-phase scroll fires for every scroller in the document, and
    // `updatePosition` reads a rect plus offsetWidth/offsetHeight — three
    // forced layouts per event while any admin popover is open.
    const reposition = createAnimationFrameScheduler(updatePosition);
    const onReposition = () => reposition.schedule();
    window.addEventListener('resize', onReposition, { passive: true });
    window.addEventListener('scroll', onReposition, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      reposition.cancel();
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onCloseRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      // Autofocus targets first, then whatever the shared policy considers
      // focusable — a popover is not a trap, so it needs the list but not the
      // visibility walk.
      const initial = panel?.querySelector<HTMLElement>(
        `[data-popover-autofocus], [role="menuitem"]:not([disabled]), ${FOCUSABLE_SELECTOR}`,
      );
      (initial ?? panel)?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [anchorRef, open]);

  useEscape(open, () => {
    onClose();
    requestAnimationFrame(() => anchorRef.current?.focus());
  });

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      role={role}
      aria-label={label}
      style={style}
      onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (role !== 'menu') return;
        const items = Array.from(
          panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ??
            [],
        );
        if (items.length === 0) return;
        const index = items.indexOf(document.activeElement as HTMLElement);
        let next = index;
        if (event.key === 'ArrowDown') next = (index + 1) % items.length;
        else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = items.length - 1;
        else if (event.key === 'Tab') {
          onClose();
          return;
        } else return;
        if (!items[next]) return;
        event.preventDefault();
        items[next]?.focus();
      }}
      className={cn(
        'admin-popover fixed z-[75] max-h-[min(28rem,calc(100vh-1rem))] overflow-y-auto rounded-[var(--radius)] border border-border-overlay bg-overlay p-1.5 shadow-xl outline-none',
        className,
      )}
    >
      {children}
    </div>,
    container ?? document.body,
  );
}

/** Async confirm dialog: a spinner while `onConfirm` runs, and its thrown error inline. */
export function ConfirmDialog(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  /** Typed before the button unlocks, for a loss nobody can undo. Passing it blank still asks. */
  confirmText?: string | null | undefined;
  /** Something to know before confirming, under the description. */
  children?: ReactNode;
  onConfirm: () => Promise<void> | void;
}) {
  const { open, onClose, title, description, onConfirm } = props;
  const { confirmLabel = 'Confirm', destructive = false } = props;
  const [typed, setTyped] = useState('');
  const asksTyping = 'confirmText' in props;
  const phrase = confirmPhrase(props.confirmText);
  const locked = asksTyping && readableText(typed) !== phrase;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);
  const runSeqRef = useRef(0);
  const busyRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runSeqRef.current += 1;
    };
  }, []);
  useEffect(() => {
    runSeqRef.current += 1;
    busyRef.current = false;
    if (open) {
      setBusy(false);
      setError('');
    }
  }, [open]);
  // Before paint, so text typed for one target can never confirm the next.
  useLayoutEffect(() => {
    if (open) setTyped('');
  }, [open, phrase, title, description]);
  const run = () => {
    if (busyRef.current || busy || locked) return;
    busyRef.current = true;
    const seq = ++runSeqRef.current;
    setBusy(true);
    setError('');
    const isCurrent = () => mountedRef.current && runSeqRef.current === seq;
    const fail = (err: unknown) => {
      if (!isCurrent()) return;
      busyRef.current = false;
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Action failed');
    };
    try {
      void Promise.resolve(onConfirm()).then(() => {
        if (!isCurrent()) return;
        busyRef.current = false;
        setBusy(false);
        onClose();
      }, fail);
    } catch (err: unknown) {
      fail(err);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={description}
      footer={
        <>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={busy || locked ? -1 : 0}
            type="button"
            className={destructive ? dangerCls : primaryBtnCls}
            disabled={busy || locked}
            onClick={run}
          >
            {busy ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      {props.children}
      {asksTyping ? (
        <TypedConfirmField
          phrase={phrase}
          value={typed}
          onChange={setTyped}
          onSubmit={run}
          disabled={busy}
        />
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
