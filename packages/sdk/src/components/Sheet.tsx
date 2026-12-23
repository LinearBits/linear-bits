import { useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2Icon, Minimize2Icon, XIcon } from 'lucide-react';
import { Admonition, type AdmonitionType } from '@linearbits/design/ui/Admonition';
import { LoadingLine } from '@linearbits/design/ui/ChromePolish';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { Btn } from '@linearbits/design/ui/formControls';
import { cn } from '@linearbits/design/ui/cn';
import { useBodyScrollLock } from '@linearbits/design/ui/useBodyScrollLock';
import { useFocusTrap } from '@linearbits/design/ui/useFocusTrap';
import { useModuleScreen } from './screen';

/**
 * Right-hand side sheet (record detail, create / edit forms) and the centred
 * confirm dialog. Both trap focus, close on Escape, and restore focus to the
 * trigger — Learn's dialog behaviour, drawn in ERP proportions. When the
 * trigger is removed or disabled by what the dialog did, focus goes to
 * `restoreFocusTo` instead of the page body.
 */
function Overlay({
  open,
  onClose,
  labelledBy,
  describedBy,
  className,
  role = 'dialog',
  dir,
  restoreFocusTo,
  children,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly labelledBy: string;
  readonly describedBy?: string | undefined;
  readonly className: string;
  readonly role?: 'dialog' | 'alertdialog';
  readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Portalled out of the app frame, so the screen's hue is set here again.
  const hue = useModuleScreen()?.hue ?? 'indigo';
  useFocusTrap(open, panelRef, { onEscape: onClose, fallbackFocusRef: restoreFocusTo });
  useBodyScrollLock(open);
  if (!open || typeof document === 'undefined') return null;
  // The ERP page's compact or spacious type scale; comfortable follows the app's, as the page does.
  const erpDensity = document.documentElement.dataset['erpDensity'];
  const density = erpDensity === 'compact' || erpDensity === 'spacious' ? erpDensity : undefined;
  return createPortal(
    <div
      data-erp-hue={hue}
      data-density={density}
      className="erp-overlay fixed inset-0 z-[80] flex"
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-[color:color-mix(in_srgb,var(--bg)_70%,transparent)] backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role={role}
        dir={dir}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={cn('relative flex min-w-0 flex-col bg-panel text-ink shadow-xl', className)}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

const SHEET_WIDE_KEY = 'lb:sheet-wide';

function readSheetWide(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SHEET_WIDE_KEY) === '1';
  } catch {
    return false;
  }
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  loading = false,
  restoreFocusTo,
  children,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly footer?: ReactNode;
  /** Subtle top-edge progress bar while saving or refreshing panel content. */
  readonly loading?: boolean | undefined;
  /** Focus lands here on close when the trigger is gone or disabled. */
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly children: ReactNode;
}) {
  const id = useId();
  const [wide, setWide] = useState<boolean>(readSheetWide);
  const toggleWide = () => {
    const next = !wide;
    setWide(next);
    try {
      window.localStorage.setItem(SHEET_WIDE_KEY, next ? '1' : '0');
    } catch {
      // The width control also works without storage.
    }
  };

  return (
    <Overlay
      open={open}
      onClose={onClose}
      labelledBy={id}
      describedBy={subtitle ? `${id}-subtitle` : undefined}
      restoreFocusTo={restoreFocusTo}
      className={cn(
        'erp-sheet ms-auto h-full w-full border-s border-edge transition-[max-width] duration-150 motion-reduce:transition-none',
        wide ? 'max-w-[min(56rem,100vw)]' : 'max-w-[min(34rem,100vw)]',
      )}
    >
      <header className="flex max-h-[32dvh] shrink-0 items-start gap-2 overflow-auto border-b border-edge px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 id={id} className={cn(chromeText.title, 'wrap-anywhere')}>
            {title}
          </h2>
          {subtitle && (
            <p id={`${id}-subtitle`} className={cn(chromeText.xs, 'mt-1 wrap-anywhere text-ink2')}>
              {subtitle}
            </p>
          )}
        </div>
        <div className="sticky top-0 flex shrink-0 items-center gap-0.5">
          <button
            tabIndex={0}
            type="button"
            onClick={toggleWide}
            aria-pressed={wide}
            aria-label={wide ? 'Compact panel width' : 'Expand panel width'}
            title={wide ? 'Compact panel width' : 'Expand panel width'}
            className={cn(
              'hidden size-7 place-items-center text-ink3 hover:bg-panel hover:text-ink sm:grid pointer-coarse:size-11',
              RADIUS_CTRL,
              focusRing,
            )}
          >
            {wide ? (
              <Minimize2Icon className="size-3.5" aria-hidden="true" />
            ) : (
              <Maximize2Icon className="size-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className={cn(
              'grid size-7 place-items-center text-ink3 hover:bg-panel hover:text-ink pointer-coarse:size-11',
              RADIUS_CTRL,
              focusRing,
            )}
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>
      <LoadingLine loading={loading} label="Loading panel" className="-mt-px" />
      <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {children}
      </div>
      {footer && (
        <footer className="flex max-h-[40dvh] shrink-0 flex-wrap items-center justify-end gap-2 overflow-auto border-t border-edge bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          {footer}
        </footer>
      )}
    </Overlay>
  );
}

/**
 * A centred confirmation. `tone` draws the confirm button as `danger` (the
 * default) or `primary` for a step that destroys nothing. `cancelLabel`,
 * `busyLabel`, and `dir` localise it.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  busyLabel = 'Working…',
  tone = 'danger',
  alert,
  dir,
  busy = false,
  restoreFocusTo,
  onConfirm,
  onClose,
}: {
  readonly open: boolean;
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string | undefined;
  readonly busyLabel?: string | undefined;
  readonly tone?: 'danger' | 'primary' | undefined;
  /** Optional edge-to-edge Admonition band below the dialog header. */
  readonly alert?:
    | {
        readonly type?: AdmonitionType | undefined;
        readonly title?: ReactNode;
        readonly description?: ReactNode;
      }
    | undefined;
  readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
  readonly busy?: boolean;
  /** Focus lands here on close when the trigger is gone or disabled. */
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}) {
  const id = useId();
  return (
    <Overlay
      open={open}
      onClose={busy ? () => undefined : onClose}
      labelledBy={id}
      describedBy={`${id}-message`}
      role="alertdialog"
      dir={dir}
      restoreFocusTo={restoreFocusTo}
      className={cn(
        'erp-confirm m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100vw-2rem))] overflow-hidden border border-edge p-0 wrap-anywhere overscroll-contain',
        RADIUS_SHELL,
      )}
    >
      <header className="border-b border-edge px-4 py-3">
        <h2 id={id} className={cn(chromeText.title, 'm-0')}>
          {title}
        </h2>
      </header>
      {alert ? (
        <Admonition
          flush
          layout="vertical"
          type={alert.type ?? (tone === 'danger' ? 'destructive' : 'warning')}
          title={alert.title}
          description={alert.description}
          className="-mt-px border-t-0"
        />
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
        <p id={`${id}-message`} className={cn(chromeText.sm, 'm-0 leading-relaxed text-ink2')}>
          {body}
        </p>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-edge bg-surface-75 px-4 py-2.5">
        <Btn variant="quiet" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </Btn>
        <Btn variant={tone === 'primary' ? 'primary' : 'danger'} onClick={onConfirm} loading={busy}>
          {busy ? busyLabel : confirmLabel}
        </Btn>
      </footer>
    </Overlay>
  );
}
