import { createPortal } from 'react-dom';
import type { RefObject } from 'react';
import { Trash2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

export function PlanDeleteConfirmModal({
  modalRef,
  onCancel,
  onConfirm,
}: {
  modalRef: RefObject<HTMLDivElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return createPortal(
    <div
      className="product-confirm-backdrop fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-bg/75 p-4"
      onClick={onCancel}
      role="presentation"
    >
      <div
        ref={modalRef}
        className="product-confirm-modal w-full max-w-sm rounded-lg border border-edge bg-panel p-6 shadow-theme-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-plan-title"
        aria-describedby="delete-plan-description"
      >
        <div className="product-confirm-modal__icon">
          <Trash2Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 id="delete-plan-title" className="mb-1 font-semibold text-ink">
          Delete session?
        </h3>
        <p id="delete-plan-description" className={cn('mb-5 text-ink3', chromeText.sm)}>
          This permanently deletes the session and its progress. The problems themselves stay in the
          library.
        </p>
        <div className="product-confirm-modal__actions flex justify-end gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={onCancel}
            className="product-confirm-modal__cancel rounded-md border border-edge px-4 py-2 text-sm font-medium text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            Cancel
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={onConfirm}
            className="product-confirm-modal__danger rounded-md bg-bad px-4 py-2 text-sm font-semibold text-bad-foreground shadow-theme-sm transition hover:opacity-90"
          >
            Delete
          </button>
        </div>
      </div>
    </div>,
    document.getElementById('root') ?? document.body,
  );
}
