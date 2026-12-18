import type { RefObject } from 'react';
import { Trash2 } from 'lucide-react';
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
  return (
    <div
      className="product-confirm-backdrop fixed inset-0 z-50 flex items-center justify-center bg-bg/70 p-4 backdrop-blur-md"
      onClick={onCancel}
      role="presentation"
    >
      <div
        ref={modalRef}
        className="product-confirm-modal w-full max-w-sm rounded-2xl border border-edge bg-panel/95 p-6 shadow-theme-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-plan-title"
        aria-describedby="delete-plan-description"
      >
        <div className="product-confirm-modal__icon">
          <Trash2 className="h-5 w-5" />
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
            type="button"
            onClick={onCancel}
            className="product-confirm-modal__cancel rounded-xl border border-edge px-4 py-2 text-sm font-medium text-ink3 transition hover:bg-panel2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="product-confirm-modal__danger rounded-xl bg-bad px-4 py-2 text-sm font-semibold text-bad-foreground shadow-theme-sm transition hover:opacity-90"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
