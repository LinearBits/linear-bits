/**
 * Dirty-form dismissal guard for dialogs and side panels.
 *
 * `useConfirmOnClose({ checkIsDirty, onClose })` intercepts every close attempt
 * (backdrop, Escape, close icon, footer Cancel): a clean form closes at once; a
 * dirty one opens `DiscardChangesDialog`, where `Keep editing` returns to the
 * form and `Discard changes` closes it. Route footer Cancel through
 * `confirmOnClose` and the container's dismissal through `handleOpenChange`
 * (or pass `confirmOnClose` as its `onClose`), then render
 * `<DiscardChangesDialog {...modalProps} />`.
 *
 * Guard controlled close attempts only — not route changes or unmounts.
 *
 * Adapted from Supabase apps/studio/hooks/ui/useConfirmOnClose.tsx and
 * apps/studio/components/ui-patterns/Dialogs/DiscardChangesConfirmationDialog.tsx (Apache-2.0).
 */
import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Button } from './formControls';
import { DialogFooter, DialogHeader, DialogSection, SectionedDialog } from './SectionedDialog';

export interface ConfirmOnCloseModalProps {
  readonly visible: boolean;
  /** Confirms the discard: hides the prompt and closes the guarded container. */
  readonly onClose: () => void;
  /** Keeps editing: hides the prompt only. */
  readonly onCancel: () => void;
}

export interface UseConfirmOnCloseOptions {
  /** Read at close time, so it always sees the latest form state. */
  readonly checkIsDirty: () => boolean;
  readonly onClose: () => void;
}

export interface UseConfirmOnCloseResult {
  /** Close attempt: closes immediately when clean, otherwise asks first. */
  readonly confirmOnClose: () => void;
  /** Radix-style `onOpenChange` adapter: `false` routes through `confirmOnClose`. */
  readonly handleOpenChange: (open: boolean) => void;
  readonly modalProps: ConfirmOnCloseModalProps;
}

export function useConfirmOnClose({
  checkIsDirty,
  onClose,
}: UseConfirmOnCloseOptions): UseConfirmOnCloseResult {
  const [visible, setVisible] = useState(false);
  const checkIsDirtyRef = useRef(checkIsDirty);
  checkIsDirtyRef.current = checkIsDirty;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const confirmOnClose = useCallback(() => {
    if (checkIsDirtyRef.current()) setVisible(true);
    else onCloseRef.current();
  }, []);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) confirmOnClose();
    },
    [confirmOnClose],
  );

  const discard = useCallback(() => {
    setVisible(false);
    onCloseRef.current();
  }, []);

  const keepEditing = useCallback(() => setVisible(false), []);

  const modalProps = useMemo<ConfirmOnCloseModalProps>(
    () => ({ visible, onClose: discard, onCancel: keepEditing }),
    [visible, discard, keepEditing],
  );

  return useMemo(
    () => ({ confirmOnClose, handleOpenChange, modalProps }),
    [confirmOnClose, handleOpenChange, modalProps],
  );
}

export interface DiscardChangesDialogProps extends ConfirmOnCloseModalProps {
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly confirmLabel?: ReactNode;
  readonly cancelLabel?: ReactNode;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  /** Extra content under the description, e.g. an opt-out checkbox. */
  readonly children?: ReactNode;
}

/**
 * "Discard changes?" alert dialog. Escape, the backdrop, and `Keep editing`
 * all keep editing; only `Discard changes` closes the guarded container.
 */
export function DiscardChangesDialog({
  visible,
  onClose,
  onCancel,
  title = 'Discard changes?',
  description = 'You have unsaved changes. If you close now, they will be lost.',
  confirmLabel = 'Discard changes',
  cancelLabel = 'Keep editing',
  restoreFocusTo,
  children,
}: DiscardChangesDialogProps) {
  const titleId = useId();
  const descId = useId();
  const hasDescription = description !== undefined && description !== null && description !== '';

  return (
    <SectionedDialog
      open={visible}
      onClose={onCancel}
      size="small"
      role="alertdialog"
      labelledBy={titleId}
      describedBy={hasDescription ? descId : undefined}
      restoreFocusTo={restoreFocusTo}
    >
      <DialogHeader id={titleId} title={title} />
      {hasDescription || children ? (
        <DialogSection className="space-y-3">
          {hasDescription ? (
            <p id={descId} className="m-0 text-xs leading-relaxed text-ink2">
              {description}
            </p>
          ) : null}
          {children}
        </DialogSection>
      ) : null}
      <DialogFooter>
        <Button variant="default" size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="danger" size="sm" onClick={onClose}>
          {confirmLabel}
        </Button>
      </DialogFooter>
    </SectionedDialog>
  );
}
