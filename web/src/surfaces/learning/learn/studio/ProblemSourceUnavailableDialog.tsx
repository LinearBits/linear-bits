import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useWorkspaceNavigation } from '@/store/workspace';

export function ProblemSourceUnavailableDialog() {
  const { problemSourceNotice, dismissProblemSourceNotice } = useWorkspaceNavigation();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const detailId = useId();

  useFocusTrap(problemSourceNotice !== null, panelRef, {
    onEscape: dismissProblemSourceNotice,
    initialFocusSelector: '[data-problem-source-dismiss]',
  });
  useBodyScrollLock(problemSourceNotice !== null);

  if (!problemSourceNotice || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center bg-bg/70 p-4 backdrop-blur-[2px]">
      <button
        tabIndex={0}
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close problem notice"
        onClick={dismissProblemSourceNotice}
      />
      <div
        ref={panelRef}
        className={`relative w-full max-w-md overflow-hidden border border-edge bg-panel p-0 shadow-theme-xl overscroll-contain ${RADIUS_SHELL}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={detailId}
      >
        <header className="flex items-center justify-between gap-2 border-b border-edge px-4 py-3">
          <h2 id={titleId} className="m-0 text-sm font-semibold text-ink">
            Problem not ready yet
          </h2>
          <button
            tabIndex={0}
            type="button"
            className={`grid size-7 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink ${RADIUS_CTRL}`}
            aria-label="Close"
            onClick={dismissProblemSourceNotice}
          >
            <XIcon className="size-3.5" aria-hidden />
          </button>
        </header>
        <Admonition
          flush
          type="warning"
          layout="vertical"
          className="-mt-px border-t-0"
          description={
            <span id={detailId}>
              Practice code for {problemSourceNotice.itemTitle} isn’t available right now, so we
              kept you on this page. Choose another problem for now.
            </span>
          }
        />
        <footer className="flex justify-end border-t border-edge bg-surface-75 px-4 py-2.5">
          <button
            tabIndex={0}
            type="button"
            data-problem-source-dismiss
            className={`bg-accent px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] transition hover:opacity-90 ${RADIUS_CTRL}`}
            onClick={dismissProblemSourceNotice}
          >
            Got it
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
