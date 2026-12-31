import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from 'lucide-react';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { cn } from './runStudioStyles';

/**
 * A side sheet for Run Studio's extra reading, so the results pane stays one
 * screen tall. It stays mounted while closed (hidden), so a measurement, a
 * twist check or a review the learner already paid for survives closing it.
 */
export function RunStudioSheet({
  open,
  onClose,
  title,
  icon,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, { onEscape: onClose });
  useBodyScrollLock(open);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-bg/50 backdrop-blur-[2px]"
      data-run-studio-sheet=""
      hidden={!open}
      // A click, not a pointer-down: closing on press hid the backdrop before
      // the tap's click landed, which then hit Run or Submit underneath.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'absolute inset-y-0 end-0 flex w-[min(100vw,32rem)] flex-col border-s border-line bg-panel text-ink shadow-xl',
          className,
        )}
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
          {icon}
          <h2 id={titleId} className="m-0 min-w-0 flex-1 text-sm font-semibold text-ink">
            {title}
          </h2>
          <button
            tabIndex={0}
            type="button"
            className="grid h-7 w-7 place-items-center rounded text-ink3 transition hover:bg-panel2 hover:text-ink active:scale-[0.95] pointer-coarse:size-11"
            aria-label={`Close ${title}`}
            onClick={onClose}
          >
            <XIcon className="h-4 w-4" aria-hidden />
          </button>
        </header>
        <div className="ws-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
