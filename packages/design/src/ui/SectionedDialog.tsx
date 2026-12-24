/**
 * Supabase Studio modality primitives:
 * - `SectionedDialog` (`p-0` modal split into `DialogHeader`, flush `Admonition`,
 *   `DialogSection` / `DialogSectionSeparator`, and tinted `DialogFooter`)
 * - `TextConfirmDialog` ("Type <token> to confirm" destructive safeguard with optional copy pill)
 * - `SheetSection` & `SheetSeparator` for structured side-panel forms.
 */
import { CheckIcon, CopyIcon, XIcon } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Admonition, type AdmonitionType } from './Admonition';
import { cn } from './cn';
import { confirmPhrase, readableText } from './confirmPhrase';
import { copyToClipboard } from './copyToClipboard';
import { Btn, TextInput } from './formControls';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from './typography';
import { useBodyScrollLock } from './useBodyScrollLock';
import { useFocusTrap } from './useFocusTrap';

export type DialogSize = 'small' | 'medium' | 'large' | 'xlarge';

const DIALOG_SIZE: Record<DialogSize, string> = {
  small: 'max-w-[26rem]',
  medium: 'max-w-[32rem]',
  large: 'max-w-[42rem]',
  xlarge: 'max-w-[54rem]',
};

export interface SectionedDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly size?: DialogSize | undefined;
  readonly role?: 'dialog' | 'alertdialog' | undefined;
  readonly labelledBy: string;
  readonly describedBy?: string | undefined;
  readonly closeOnBackdrop?: boolean | undefined;
  readonly closeOnEscape?: boolean | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

export function SectionedDialog({
  open,
  onClose,
  size = 'medium',
  role = 'dialog',
  labelledBy,
  describedBy,
  closeOnBackdrop = true,
  closeOnEscape = true,
  restoreFocusTo,
  className,
  children,
}: SectionedDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, {
    ...(closeOnEscape ? { onEscape: onClose } : {}),
    ...(restoreFocusTo ? { fallbackFocusRef: restoreFocusTo } : {}),
  });
  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-slot="sectioned-dialog-overlay"
      className="fixed inset-0 z-[var(--z-modal,100)] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={closeOnBackdrop ? onClose : undefined}
        className="absolute inset-0 cursor-default bg-[color:color-mix(in_srgb,var(--bg)_68%,transparent)] backdrop-blur-[2px] motion-safe:animate-fade-in"
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={cn(
          'relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden border border-edge bg-panel text-ink shadow-xl overscroll-contain motion-safe:animate-dialog-in',
          RADIUS_SHELL,
          DIALOG_SIZE[size],
          className,
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export interface DialogHeaderProps {
  readonly id?: string | undefined;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly descriptionId?: string | undefined;
  readonly onClose?: (() => void) | undefined;
  readonly closeLabel?: string | undefined;
  readonly className?: string | undefined;
}

export function DialogHeader({
  id,
  title,
  description,
  descriptionId,
  onClose,
  closeLabel = 'Close dialog',
  className,
}: DialogHeaderProps) {
  return (
    <header
      data-slot="dialog-header"
      className={cn(
        'flex shrink-0 items-start justify-between gap-3 border-b border-edge px-4 py-3',
        className,
      )}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <h2 id={id} className="m-0 text-sm font-semibold leading-snug text-ink">
          {title}
        </h2>
        {description ? (
          <p id={descriptionId} className="m-0 text-xs leading-snug text-ink3">
            {description}
          </p>
        ) : null}
      </div>
      {onClose ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className={cn(
            focusRing,
            RADIUS_CTRL,
            '-me-1 -mt-0.5 grid size-7 shrink-0 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink pointer-coarse:size-11',
          )}
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </header>
  );
}

export function DialogSection({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="dialog-section" className={cn('min-w-0 px-4 py-3.5', className)} {...props} />
  );
}

export function DialogSectionSeparator({ className }: { readonly className?: string | undefined }) {
  return <div role="separator" className={cn('h-px w-full shrink-0 bg-edge', className)} />;
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <footer
      data-slot="dialog-footer"
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-edge bg-surface-75 px-4 py-2.5',
        className,
      )}
      {...props}
    />
  );
}

/* ── SheetSection / SheetSeparator for side-panel forms ── */

export function SheetSection({
  title,
  description,
  className,
  children,
  ...props
}: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  readonly title?: ReactNode;
  readonly description?: ReactNode;
}) {
  return (
    <div
      data-slot="sheet-section"
      className={cn('space-y-3 py-3.5 first:pt-0', className)}
      {...props}
    >
      {title || description ? (
        <div className="space-y-0.5">
          {title ? <h3 className="m-0 text-xs font-semibold text-ink">{title}</h3> : null}
          {description ? <p className="m-0 text-xs text-ink3">{description}</p> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export function SheetSeparator({ className }: { readonly className?: string | undefined }) {
  return <div role="separator" className={cn('-mx-4 h-px bg-border-muted sm:-mx-5', className)} />;
}

/* ── TextConfirmDialog: "Type <token> to confirm" destructive modal ── */

export interface TextConfirmDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  /** Passing it blank still asks for typing. */
  readonly confirmString: string | null | undefined;
  readonly confirmPlaceholder?: string | undefined;
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly alert?:
    | {
        readonly type?: AdmonitionType | undefined;
        readonly title?: ReactNode;
        readonly description?: ReactNode;
      }
    | undefined;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  readonly variant?: 'danger' | 'primary' | undefined;
  readonly loading?: boolean | undefined;
  readonly enableCopy?: boolean | undefined;
  readonly caseInsensitive?: boolean | undefined;
  readonly size?: DialogSize | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
}

export function TextConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  confirmString,
  confirmPlaceholder,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  alert,
  description,
  children,
  variant = 'danger',
  loading = false,
  enableCopy = false,
  caseInsensitive = false,
  size = 'small',
  restoreFocusTo,
}: TextConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [copied, setCopied] = useState(false);

  const phrase = confirmPhrase(confirmString);

  const about = typeof description === 'string' ? description : '';

  // Before paint, so text typed for one target can never confirm the next.
  useLayoutEffect(() => {
    if (open) {
      setTyped('');
      setCopied(false);
    }
  }, [open, phrase, title, about]);

  // A dialog this one replaces hands focus back to the opener after `autoFocus` took it.
  useEffect(() => {
    if (open) document.getElementById(inputId)?.focus({ preventScroll: true });
  }, [open, inputId]);

  useEffect(() => {
    if (!copied) return undefined;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const candidate = readableText(typed);
  const matches = caseInsensitive
    ? candidate.toLowerCase() === phrase.toLowerCase()
    : candidate === phrase;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!matches || loading) return;
    onConfirm();
  };

  const handleCopy = () => {
    copyToClipboard(phrase, {
      onSuccess: () => setCopied(true),
      onError: () => setCopied(false),
    });
  };

  return (
    <SectionedDialog
      open={open}
      onClose={loading ? () => undefined : onClose}
      size={size}
      role="alertdialog"
      labelledBy={titleId}
      describedBy={description ? descId : undefined}
      closeOnBackdrop={!loading}
      closeOnEscape={!loading}
      restoreFocusTo={restoreFocusTo}
    >
      <DialogHeader id={titleId} title={title} onClose={loading ? undefined : onClose} />
      {alert ? (
        <Admonition
          flush
          layout="vertical"
          type={alert.type ?? (variant === 'danger' ? 'destructive' : 'warning')}
          title={alert.title}
          description={alert.description}
          className="-mt-px border-t-0"
        />
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {description ? (
          <>
            <DialogSection>
              <p id={descId} className="m-0 text-xs leading-relaxed text-ink2">
                {description}
              </p>
            </DialogSection>
            <DialogSectionSeparator />
          </>
        ) : null}
        {children ? (
          <>
            <DialogSection>{children}</DialogSection>
            <DialogSectionSeparator />
          </>
        ) : null}
        <form onSubmit={handleSubmit} autoComplete="off">
          <DialogSection className="space-y-2.5">
            <label htmlFor={inputId} className="block text-xs leading-relaxed text-ink2">
              Type{' '}
              {enableCopy ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={handleCopy}
                  className={cn(
                    focusRing,
                    'inline-flex items-center gap-1 rounded border border-edge bg-panel2 px-1.5 py-px font-mono text-[11px] font-medium text-ink transition-colors hover:border-border-control',
                  )}
                >
                  <span className="break-all">{phrase}</span>
                  {copied ? (
                    <CheckIcon className="size-3 text-good" aria-hidden="true" />
                  ) : (
                    <CopyIcon className="size-3 text-ink3" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <code className="rounded border border-edge bg-panel2 px-1.5 py-px font-mono text-[11px] font-medium text-ink break-all">
                  {phrase}
                </code>
              )}{' '}
              to confirm.
              <span className="sr-only" role="status">
                {copied ? 'Confirmation text copied to clipboard' : ''}
              </span>
            </label>
            <TextInput
              id={inputId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={confirmPlaceholder}
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={loading}
            />
          </DialogSection>
          <DialogFooter>
            <Btn variant="quiet" onClick={onClose} disabled={loading}>
              {cancelLabel}
            </Btn>
            <Btn type="submit" variant={variant} disabled={!matches || loading} loading={loading}>
              {confirmLabel}
            </Btn>
          </DialogFooter>
        </form>
      </div>
    </SectionedDialog>
  );
}

/* ── SidePanel: Supabase Studio slide-over Sheet drawer ── */

export type SidePanelSize = 'small' | 'medium' | 'large' | 'xlarge';

const SIDE_PANEL_SIZE: Record<SidePanelSize, string> = {
  small: 'max-w-[24rem]',
  medium: 'max-w-[32rem]',
  large: 'max-w-[44rem]',
  xlarge: 'max-w-[58rem]',
};

export interface SidePanelProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly side?: 'right' | 'left' | undefined;
  readonly size?: SidePanelSize | undefined;
  readonly footer?: ReactNode;
  readonly closeOnBackdrop?: boolean | undefined;
  readonly closeOnEscape?: boolean | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly className?: string | undefined;
  readonly bodyClassName?: string | undefined;
  readonly children: ReactNode;
}

/** Supabase Studio slide-over drawer with sticky header, scrollable body, and pinned footer. */
export function SidePanel({
  open,
  onClose,
  title,
  description,
  side = 'right',
  size = 'medium',
  footer,
  closeOnBackdrop = true,
  closeOnEscape = true,
  restoreFocusTo,
  className,
  bodyClassName,
  children,
}: SidePanelProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useFocusTrap(open, panelRef, {
    ...(closeOnEscape ? { onEscape: onClose } : {}),
    ...(restoreFocusTo ? { fallbackFocusRef: restoreFocusTo } : {}),
  });
  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-slot="side-panel-overlay"
      className={cn(
        'fixed inset-0 z-[var(--z-modal,100)] flex',
        side === 'left' ? 'justify-start' : 'justify-end',
      )}
    >
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={closeOnBackdrop ? onClose : undefined}
        className="absolute inset-0 cursor-default bg-[color:color-mix(in_srgb,var(--bg)_62%,transparent)] backdrop-blur-[1px] motion-safe:animate-fade-in"
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-slot="side-panel"
        data-side={side}
        className={cn(
          'relative flex h-full w-full flex-col bg-studio text-ink shadow-xl overscroll-contain',
          side === 'left'
            ? 'border-r border-border-default motion-safe:animate-sheet-in-left'
            : 'border-l border-border-default motion-safe:animate-sheet-in-right',
          SIDE_PANEL_SIZE[size],
          className,
        )}
      >
        <DialogHeader
          id={titleId}
          title={title}
          description={description}
          descriptionId={description ? descriptionId : undefined}
          onClose={onClose}
          closeLabel="Close panel"
          className="bg-surface-100"
        />
        <div
          data-slot="side-panel-body"
          className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-4', bodyClassName)}
        >
          {children}
        </div>
        {footer ? <DialogFooter>{footer}</DialogFooter> : null}
      </aside>
    </div>,
    document.body,
  );
}
