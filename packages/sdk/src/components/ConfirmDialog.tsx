import { useId, type ReactNode, type RefObject } from 'react';
import { Admonition, type AdmonitionType } from '@linearbits/design/ui/Admonition';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { Btn } from '@linearbits/design/ui/formControls';
import { cn } from '@linearbits/design/ui/cn';
import { Overlay } from './Overlay';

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
