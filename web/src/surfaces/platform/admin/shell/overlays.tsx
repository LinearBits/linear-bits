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
import { Loader2Icon, XIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, dangerCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { TypedConfirmField } from '@admin/shell/TypedConfirmField';
import { confirmPhrase, readableText } from '@linearbits/design/ui/confirmPhrase';
import { FOCUSABLE_SELECTOR } from '@linearbits/shared/ui/focusable';
import { AdminDetailSuppress } from '@admin/shell/detail/adminDetailContext';
import { isAppQuestionOpen } from '@/lib/chrome/confirmDialogStore';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';

/**
 * The console used to keep its own focus trap, with its own idea of which
 * elements are focusable — a fourth answer in a repo that only ever needed one,
 * and the only one that still counted a hidden input and an `[inert]` subtree as
 * focusable. It is now the app's `useFocusTrap`, re-exported here so the
 * console's overlay kit stays the single import for module authors.
 *
 * Escape stays with `useEscape` below, NOT with the trap: the shared trap fires
 * on a bubbling `document` listener, while `useEscape` is a capturing `window`
 * listener that calls `stopPropagation`, so the stack decides which overlay
 * closes and the trap never sees the key. That is why no admin overlay passes
 * `onEscape`.
 */
export { useBodyScrollLock, useFocusTrap };

/**
 * Open overlays, oldest first. Every `useEscape` listener sits on the same
 * window node in the same phase, so `stopPropagation` between them stops
 * nothing — one Escape used to dismiss the command palette, the sheet under it,
 * and the mobile drawer under that. Only the top of this stack reacts, so
 * Escape unwinds exactly one overlay per press.
 */
const escapeStack: symbol[] = [];

export function useEscape(
  open: boolean,
  onClose: () => void,
  /** Return true to let this Escape through untouched (a field's own key). */
  ignore?: (event: KeyboardEvent) => boolean,
) {
  const onCloseRef = useRef(onClose);
  const ignoreRef = useRef(ignore);
  useEffect(() => {
    onCloseRef.current = onClose;
    ignoreRef.current = ignore;
  }, [onClose, ignore]);
  // Deliberately keyed on `open` alone: re-running this for a new `onClose`
  // identity would re-push the token and hand an older overlay the top slot.
  useEffect(() => {
    if (!open) return;
    const token = Symbol('admin-overlay');
    escapeStack.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (escapeStack[escapeStack.length - 1] !== token || isAppQuestionOpen()) return;
      if (ignoreRef.current?.(e)) return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      const index = escapeStack.lastIndexOf(token);
      if (index >= 0) escapeStack.splice(index, 1);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);
}

/**
 * Wraps an overlay's dismiss paths (scrim, Escape, the header X) in an optional
 * caller guard, so protecting an in-progress form is a prop rather than
 * something each module has to remember to re-implement around `onClose`.
 */
function useDismiss(onClose: () => void, confirmDismiss?: () => boolean | Promise<boolean>) {
  const pendingRef = useRef(false);
  return useCallback(() => {
    if (pendingRef.current) return;
    if (!confirmDismiss) {
      onClose();
      return;
    }
    const allowed = confirmDismiss();
    if (typeof allowed === 'boolean') {
      if (allowed) onClose();
      return;
    }
    pendingRef.current = true;
    void allowed.then(
      (ok) => {
        pendingRef.current = false;
        if (ok) onClose();
      },
      () => {
        pendingRef.current = false;
      },
    );
  }, [confirmDismiss, onClose]);
}

interface OverlayHeaderProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  titleId: string;
  /** Named so the panel can point `aria-describedby` at it. */
  descriptionId: string;
  onClose: () => void;
  accent?: string;
  /**
   * Clamp the header to one line. Sheets set this: they are wide, and their
   * description is a record label (table name, user label) that reads better
   * elided than wrapped. Dialogs must not — a confirm dialog's title names the
   * record and its description names the consequence, and `max-w-md` clipped
   * both mid-sentence.
   */
  oneLine?: boolean;
}

function OverlayHeader({
  icon: Icon,
  title,
  description,
  titleId,
  descriptionId,
  onClose,
  accent,
  oneLine = false,
}: OverlayHeaderProps) {
  return (
    <header className="flex shrink-0 items-center gap-2.5 border-b border-border-default bg-surface-100 px-4 py-3">
      {Icon ? (
        <span
          className="grid size-7 shrink-0 place-items-center rounded-[var(--radius)]"
          style={{
            background: accent ? `${accent}22` : 'var(--accent)',
            color: accent ?? 'var(--accent-contrast)',
          }}
        >
          <Icon className="h-4 w-4" />
        </span>
      ) : null}
      <div className="min-w-0 flex-1 space-y-0.5">
        <h2
          id={titleId}
          className={cn(
            'text-sm font-semibold leading-snug text-ink',
            oneLine ? 'truncate' : 'break-words',
          )}
        >
          {title}
        </h2>
        {description ? (
          <p
            id={descriptionId}
            className={cn(
              'text-xs leading-snug text-foreground-light',
              oneLine ? 'truncate' : 'break-words',
            )}
          >
            {description}
          </p>
        ) : null}
      </div>
      <button
        tabIndex={0}
        type="button"
        onClick={onClose}
        aria-label={`Close ${title}`}
        className="admin-overlay__close grid size-7 shrink-0 place-items-center rounded-[var(--radius)] text-foreground-lighter transition-colors hover:bg-surface-200 hover:text-ink"
      >
        <XIcon className="h-3.5 w-3.5" />
      </button>
    </header>
  );
}

/** Props shared by the Sheet and Dialog overlays. */
type OverlayProps = {
  open: boolean;
  onClose: () => void;
  icon?: LucideIcon;
  title: string;
  description?: string | undefined;
  accent?: string;
  children?: ReactNode;
  footer?: ReactNode;
  width?: string;
  /** Return false (or resolve false) to keep the overlay open — e.g. an unsaved form. */
  confirmDismiss?: () => boolean | Promise<boolean>;
};

/** Ids, panel ref and guarded dismiss, plus Escape, scroll lock and focus trap while open. */
function useOverlayShell(
  open: boolean,
  onClose: () => void,
  confirmDismiss?: () => boolean | Promise<boolean>,
) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const dismiss = useDismiss(onClose, confirmDismiss);
  useEscape(open, dismiss);
  useBodyScrollLock(open);
  useFocusTrap(open, panelRef);
  return { titleId, descriptionId, panelRef, dismiss };
}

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
  children,
  footer,
  width = 'w-[min(96vw,34rem)]',
  confirmDismiss,
}: OverlayProps & { children: ReactNode }) {
  const { titleId, descriptionId, panelRef, dismiss } = useOverlayShell(
    open,
    onClose,
    confirmDismiss,
  );
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="admin-sheet-scrim fixed inset-0 z-[80] bg-[color:color-mix(in_srgb,var(--bg)_60%,transparent)] backdrop-blur-[2px]"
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
        className={cn(
          'admin-sheet absolute inset-y-0 right-0 flex flex-col border-l border-border-overlay bg-overlay text-ink shadow-xl outline-none',
          width,
        )}
      >
        <OverlayHeader
          {...(icon ? { icon } : {})}
          title={title}
          {...(description ? { description } : {})}
          {...(accent ? { accent } : {})}
          titleId={titleId}
          descriptionId={descriptionId}
          onClose={dismiss}
          oneLine
        />
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <AdminDetailSuppress>{children}</AdminDetailSuppress>
        </div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-default bg-surface-75 px-4 py-2.5">
            {footer}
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
  children,
  footer,
  width = 'max-w-md',
  confirmDismiss,
}: OverlayProps) {
  const { titleId, descriptionId, panelRef, dismiss } = useOverlayShell(
    open,
    onClose,
    confirmDismiss,
  );
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="admin-dialog-scrim fixed inset-0 z-[85] flex items-center justify-center bg-[color:color-mix(in_srgb,var(--bg)_70%,transparent)] p-2 backdrop-blur-sm sm:p-4"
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
        className={cn(
          'admin-dialog flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[var(--radius)] border border-border-overlay bg-overlay text-ink shadow-xl outline-none',
          width,
        )}
      >
        <OverlayHeader
          {...(icon ? { icon } : {})}
          title={title}
          {...(description ? { description } : {})}
          {...(accent ? { accent } : {})}
          titleId={titleId}
          descriptionId={descriptionId}
          onClose={dismiss}
        />
        {children ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <AdminDetailSuppress>{children}</AdminDetailSuppress>
          </div>
        ) : null}
        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border-default bg-surface-75 px-4 py-2.5">
            {footer}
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
  useEffect(() => {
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
    if (busy || locked) return;
    setBusy(true);
    setError('');
    const fail = (err: unknown) => {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Action failed');
    };
    try {
      void Promise.resolve(onConfirm()).then(() => {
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
