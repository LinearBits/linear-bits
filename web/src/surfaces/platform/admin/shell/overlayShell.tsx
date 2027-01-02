/**
 * Shared escape stack, dismiss guard, header, and shell hook for admin overlays.
 */
import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { XIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { isAppQuestionOpen } from '@/lib/chrome/confirmDialogStore';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';

export { useBodyScrollLock, useFocusTrap };

/**
 * Open overlays, oldest first. Only the top token reacts to Escape so nested
 * overlays unwind one press at a time.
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

export interface OverlayHeaderProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  titleId: string;
  descriptionId: string;
  onClose: () => void;
  accent?: string;
  actions?: ReactNode;
  oneLine?: boolean;
}

export function OverlayHeader({
  icon: Icon,
  title,
  description,
  titleId,
  descriptionId,
  onClose,
  accent,
  actions,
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
      <div className="flex shrink-0 items-center gap-1">
        {actions}
        <button
          tabIndex={0}
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="admin-overlay__close grid size-7 shrink-0 place-items-center rounded-[var(--radius)] text-foreground-lighter transition-colors hover:bg-surface-200 hover:text-ink active:scale-[0.95] pointer-coarse:size-11"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}

export type OverlayProps = {
  open: boolean;
  onClose: () => void;
  icon?: LucideIcon;
  title: string;
  description?: string | undefined;
  accent?: string;
  headerActions?: ReactNode;
  /** Optional flush tab bar rendered sticky directly below the header (e.g. `DialogStepTabs`). */
  tabs?: ReactNode;
  /** Changing this value scrolls the overlay body back to the top (e.g. active tab id). */
  scrollResetKey?: unknown;
  /** Optional class overrides for the scrollable overlay body (e.g. `"flex flex-col p-0"` for flush tabs). */
  bodyClassName?: string | undefined;
  children?: ReactNode;
  footer?: ReactNode;
  shortcutHint?: ReactNode;
  width?: string;
  /** Optional collapsible side-by-side rail (e.g. searchable `DialogTemplateRail`). */
  sideRail?: ReactNode;
  sideRailOpen?: boolean | undefined;
  defaultSideRailOpen?: boolean | undefined;
  onSideRailOpenChange?: ((open: boolean) => void) | undefined;
  sideRailToggleLabel?: string | undefined;
  sideRailCount?: number | undefined;
  /** Triggered by `⌘/Ctrl+Enter` or `⌘/Ctrl+S` (IME-safe). */
  onSubmitShortcut?: (() => void) | undefined;
  /** Return false (or resolve false) to keep the overlay open — e.g. an unsaved form. */
  confirmDismiss?: () => boolean | Promise<boolean>;
};

export function useOverlayShell(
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
