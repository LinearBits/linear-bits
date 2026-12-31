/**
 * Supabase Studio modality primitives:
 * - `SectionedDialog` (`p-0` modal split into `DialogHeader`, flush `Admonition`,
 *   `DialogSection` / `DialogSectionSeparator`, and tinted `DialogFooter`)
 * - `TextConfirmDialog` ("Type <token> to confirm" destructive safeguard with optional copy pill)
 * - `SheetSection` & `SheetSeparator` for structured side-panel forms.
 * - `SidePanel` (re-exported from `./SidePanel`)
 */
import { CheckIcon, CopyIcon } from 'lucide-react';
import {
  useCallback,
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
import {
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogSectionSeparator,
  type DialogHeaderProps,
} from './DialogChrome';
import { DialogDiscardBar, useDialogSubmitShortcut } from './DialogStudio';
import { Btn, TextInput } from './formControls';
import { focusRing, RADIUS_SHELL } from './typography';
import { useBodyScrollLock } from './useBodyScrollLock';
import { useFocusTrap } from './useFocusTrap';

export {
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogSectionSeparator,
  type DialogHeaderProps,
};
export { SidePanel, type SidePanelProps, type SidePanelSize } from './SidePanel';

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
  /** Optional side-by-side rail (e.g. searchable `DialogTemplateRail`). */
  readonly sideRail?: ReactNode;
  readonly sideRailOpen?: boolean | undefined;
  readonly sideRailClassName?: string | undefined;
  /** When true, dismiss attempts show an inline discard bar instead of closing immediately. */
  readonly dirty?: boolean | undefined;
  /** Blocks dismissal while saving. */
  readonly busy?: boolean | undefined;
  readonly discardMessage?: ReactNode;
  readonly discardKeepLabel?: string | undefined;
  readonly discardConfirmLabel?: string | undefined;
  /** Triggered by `⌘/Ctrl+Enter` or `⌘/Ctrl+S` (IME-safe). */
  readonly onSubmitShortcut?: (() => void) | undefined;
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
  sideRail,
  sideRailOpen = Boolean(sideRail),
  sideRailClassName,
  dirty = false,
  busy = false,
  discardMessage,
  discardKeepLabel,
  discardConfirmLabel,
  onSubmitShortcut,
  className,
  children,
}: SectionedDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (!open || !dirty) setConfirmingDiscard(false);
  }, [open, dirty]);

  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty) {
      setConfirmingDiscard((showing) => !showing);
      return;
    }
    onClose();
  }, [busy, dirty, onClose]);

  const handleSubmitKey = useDialogSubmitShortcut(onSubmitShortcut, { disabled: busy });

  useFocusTrap(open, panelRef, {
    ...(closeOnEscape ? { onEscape: requestClose } : {}),
    ...(restoreFocusTo ? { fallbackFocusRef: restoreFocusTo } : {}),
  });
  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;

  const showRail = Boolean(sideRail) && sideRailOpen;

  return createPortal(
    <div
      data-slot="sectioned-dialog-overlay"
      className="fixed inset-0 z-[var(--z-modal,100)] flex items-end justify-center p-2 sm:items-center sm:p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={closeOnBackdrop ? requestClose : undefined}
        className="absolute inset-0 cursor-default bg-[color:color-mix(in_srgb,var(--bg)_68%,transparent)] backdrop-blur-[2px] motion-safe:animate-fade-in"
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        onKeyDown={onSubmitShortcut ? handleSubmitKey : undefined}
        className={cn(
          'relative flex max-h-[calc(100dvh-1rem)] w-full overflow-hidden border border-edge bg-panel text-ink shadow-xl overscroll-contain motion-safe:animate-dialog-in sm:max-h-[calc(100dvh-2rem)]',
          showRail ? 'flex-col md:max-w-[68rem] md:flex-row' : cn('flex-col', DIALOG_SIZE[size]),
          RADIUS_SHELL,
          className,
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {children}
          {confirmingDiscard ? (
            <DialogDiscardBar
              message={discardMessage}
              keepLabel={discardKeepLabel}
              discardLabel={discardConfirmLabel}
              onKeepEditing={() => setConfirmingDiscard(false)}
              onDiscard={() => {
                setConfirmingDiscard(false);
                onClose();
              }}
            />
          ) : null}
        </div>
        {showRail ? (
          <div
            data-slot="sectioned-dialog-rail"
            className={cn(
              'flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-edge md:max-h-none md:w-[20rem] md:border-s md:border-t-0',
              sideRailClassName,
            )}
          >
            {sideRail}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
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
