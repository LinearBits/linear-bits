/**
 * Content Studio extras on top of the shared form kit in `adminFormUi`.
 * Import tokens (`btnCls`, `Field`, …) from `@admin/shell/forms/adminFormUi`.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { ExternalLinkIcon } from 'lucide-react';
import { padStudioProblemUrl } from '@linearbits/shared/api/appLinks';
import { sanitizeSvg } from '@linearbits/shared/ui/sanitizeSvg';
import { btnCls, dangerCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';

export function SvgPreview({ svg }: { svg: string }) {
  // The editors re-render on every keystroke in any field; the glyph rarely changes.
  const html = useMemo(() => sanitizeSvg(svg), [svg]);
  if (!svg.trim()) {
    return (
      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-lg border border-dashed border-edge text-[11px] text-ink3">
        no svg
      </div>
    );
  }
  return (
    <svg
      viewBox="0 0 48 48"
      className="h-16 w-16 shrink-0 rounded-lg border border-edge bg-panel2 p-2 text-ink"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function ViewOnSiteLink({ itemId }: { itemId: string }) {
  const href = padStudioProblemUrl(itemId);
  return (
    <a className={btnCls} href={href} target="_blank" rel="noreferrer">
      <ExternalLinkIcon className="h-3.5 w-3.5" /> View on site
    </a>
  );
}

/**
 * Runs an action only once the operator has agreed to lose unsaved work, through
 * the console's own ConfirmDialog.
 *
 * `window.confirm` is what the rest of the console never uses: it cannot be
 * focus-trapped or announced with the overlay contract, and after a few repeats
 * browsers offer "prevent this page from creating additional dialogs" — once
 * ticked it returns false with nothing on screen, so every guarded click becomes
 * a silent no-op with no error and no explanation.
 */
export function useDiscardGuard({
  dirty,
  title,
  description,
  confirmLabel = 'Discard changes',
}: {
  /** A callback when the answer depends on state the render does not see. */
  dirty: boolean | (() => boolean);
  title: string;
  description: string;
  confirmLabel?: string;
}) {
  const [pending, setPending] = useState<{ run: () => void } | null>(null);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // Stable so effects that register it do not re-run every keystroke.
  const guard = useCallback((run: () => void) => {
    const value = dirtyRef.current;
    if (!(typeof value === 'function' ? value() : value)) {
      run();
      return;
    }
    setPending({ run });
  }, []);

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onClose={() => setPending(null)}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      destructive
      onConfirm={() => {
        const next = pending;
        setPending(null);
        next?.run();
      }}
    />
  );

  return { guard, dialog };
}

export interface ConfirmActionRequest {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  run: () => Promise<void> | void;
}

/**
 * One-click actions that take content away from learners (archive, unpublish)
 * ask first, through the console's own ConfirmDialog. `run` throws to keep the
 * dialog open with the reason; a normal return closes it.
 */
export function useConfirmAction() {
  const [pending, setPending] = useState<ConfirmActionRequest | null>(null);
  const request = useCallback((next: ConfirmActionRequest) => setPending(next), []);
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onClose={() => setPending(null)}
      title={pending?.title ?? ''}
      description={pending?.description ?? ''}
      confirmLabel={pending?.confirmLabel ?? 'Confirm'}
      destructive={pending?.destructive ?? true}
      onConfirm={() => pending?.run()}
    />
  );
  return { request, dialog };
}

export interface SaveConflictRequest {
  /** What was saved: "item", "problem", "course". */
  noun: string;
  /** Drop this draft and load the copy the other editor saved. */
  reload: () => Promise<void> | void;
  /** Write this draft over the other editor's save. */
  keepMine: () => Promise<void> | void;
}

/**
 * Asks what to do with a save the server refused (409) because someone else
 * saved the same record after this editor loaded it. Cancel leaves the draft
 * on screen untouched.
 */
export function useSaveConflictPrompt() {
  const [pending, setPending] = useState<SaveConflictRequest | null>(null);
  const request = useCallback((next: SaveConflictRequest) => setPending(next), []);
  const choose = (pick: 'reload' | 'keepMine') => {
    const next = pending;
    setPending(null);
    if (next) void next[pick]();
  };
  const dialog = (
    <Dialog
      open={pending !== null}
      onClose={() => setPending(null)}
      title={`This ${pending?.noun ?? 'record'} changed since you opened it`}
      description="Someone else saved it after you loaded it. Reload to see their version and drop your unsaved edits, or keep yours and overwrite their save."
      footer={
        <>
          <button tabIndex={0} type="button" className={btnCls} onClick={() => setPending(null)}>
            Cancel
          </button>
          <button tabIndex={0} type="button" className={btnCls} onClick={() => choose('reload')}>
            Reload theirs
          </button>
          <button
            tabIndex={0}
            type="button"
            className={dangerCls}
            onClick={() => choose('keepMine')}
          >
            Keep mine
          </button>
        </>
      }
    />
  );
  return { request, dialog };
}
