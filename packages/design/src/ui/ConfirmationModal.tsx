/**
 * `ConfirmationModal` — the flexible confirmation dialog for decisions that need
 * more than one short paragraph: a header, an optional flush `Admonition`
 * callout, free-form body content (context, a checkbox, a select), and a tinted
 * footer with Cancel / Confirm. `onConfirm` may return a Promise; while it is
 * pending (or while `loading` is set) the dialog cannot be dismissed.
 *
 * For one-paragraph confirmations prefer a plain alert dialog; for highly
 * destructive actions that need a typed safeguard use `TextConfirmDialog`.
 *
 * Adapted from Supabase packages/ui-patterns/src/Dialogs/ConfirmationModal.tsx (Apache-2.0).
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Admonition, type AdmonitionType } from './Admonition';
import { Button } from './formControls';
import {
  DialogFooter,
  DialogHeader,
  DialogSection,
  SectionedDialog,
  type DialogSize,
} from './SectionedDialog';

export type ConfirmationModalVariant = 'default' | 'warning' | 'destructive';

export interface ConfirmationModalAlert {
  readonly type?: AdmonitionType | undefined;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
}

export interface ConfirmationModalProps {
  readonly open: boolean;
  /** Dismissal: Cancel, the close icon, Escape, or a backdrop click. Ignored while loading. */
  readonly onCancel: () => void;
  /** Return a Promise to keep the dialog busy (and undismissable) until it settles. */
  readonly onConfirm: () => void | Promise<unknown>;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly variant?: ConfirmationModalVariant | undefined;
  /** Controlled busy state. When omitted, a Promise returned by `onConfirm` drives it. */
  readonly loading?: boolean | undefined;
  readonly confirmLabel?: string | undefined;
  /** Shown on the confirm button while busy. */
  readonly confirmLabelLoading?: string | undefined;
  readonly cancelLabel?: string | undefined;
  /** Disables the confirm button (e.g. until a required body control is set). */
  readonly disabled?: boolean | undefined;
  readonly alert?: ConfirmationModalAlert | undefined;
  readonly size?: DialogSize | undefined;
  /** Allow a backdrop click to dismiss (default true). */
  readonly dismissOnBackdrop?: boolean | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  /** Applied to the body section that wraps `children`. */
  readonly className?: string | undefined;
  readonly children?: ReactNode;
}

const CONFIRM_BUTTON_VARIANT = {
  default: 'primary',
  warning: 'warning',
  destructive: 'danger',
} as const satisfies Record<ConfirmationModalVariant, string>;

const ALERT_TYPE: Record<ConfirmationModalVariant, AdmonitionType> = {
  default: 'note',
  warning: 'warning',
  destructive: 'destructive',
};

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

export function ConfirmationModal({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  variant = 'default',
  loading: loadingProp,
  confirmLabel = 'Confirm',
  confirmLabelLoading,
  cancelLabel = 'Cancel',
  disabled = false,
  alert,
  size = 'small',
  dismissOnBackdrop = true,
  restoreFocusTo,
  className,
  children,
}: ConfirmationModalProps) {
  const titleId = useId();
  const descId = useId();
  const [pending, setPending] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // A reopened dialog never starts busy from a previous run.
  useEffect(() => {
    if (open) setPending(false);
  }, [open]);

  const loading = loadingProp ?? pending;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (loading || disabled) return;
    const result = onConfirm();
    if (loadingProp === undefined && isPromiseLike(result)) {
      setPending(true);
      const settle = () => {
        if (mountedRef.current) setPending(false);
      };
      // A rejected confirm must not leave the dialog stuck busy; the caller
      // owns reporting the error.
      Promise.resolve(result).then(settle, settle);
    }
  };

  const dismiss = () => {
    if (!loading) onCancel();
  };

  const alarming = variant !== 'default';

  return (
    <SectionedDialog
      open={open}
      onClose={dismiss}
      size={size}
      role={alarming ? 'alertdialog' : 'dialog'}
      labelledBy={titleId}
      describedBy={description ? descId : undefined}
      closeOnBackdrop={dismissOnBackdrop && !loading}
      closeOnEscape={!loading}
      restoreFocusTo={restoreFocusTo}
    >
      <DialogHeader
        id={titleId}
        title={title}
        description={description}
        descriptionId={description ? descId : undefined}
        onClose={loading ? undefined : onCancel}
      />
      {alert ? (
        <Admonition
          flush
          layout="vertical"
          type={alert.type ?? ALERT_TYPE[variant]}
          title={alert.title}
          description={alert.description}
          className="-mt-px border-t-0"
        />
      ) : null}
      <form
        onSubmit={handleSubmit}
        aria-busy={loading || undefined}
        className="flex min-h-0 flex-1 flex-col"
      >
        {children ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <DialogSection className={className}>{children}</DialogSection>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="default" size="sm" onClick={dismiss} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant={CONFIRM_BUTTON_VARIANT[variant]}
            size="sm"
            loading={loading}
            disabled={disabled}
            className="truncate"
          >
            {loading && confirmLabelLoading ? confirmLabelLoading : confirmLabel}
          </Button>
        </DialogFooter>
        <span role="status" aria-live="polite" className="sr-only">
          {loading ? (confirmLabelLoading ?? 'Working…') : ''}
        </span>
      </form>
    </SectionedDialog>
  );
}
