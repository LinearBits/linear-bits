import { useId, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '../../../../shell/chromeUi';
import { downloadProjectState, type ProjectState } from '@/store/project-state';
import { isImeComposing } from '@/lib/utils/keyboard';

/**
 * Takes a getter, not the state: building the export walks every node and edge,
 * and the console bar re-renders far more often than anyone clicks Export.
 */
export function SaveProjectDialog({
  getState,
  open: controlledOpen,
  onOpenChange,
}: {
  getState: (() => ProjectState | null) | undefined;
  /** Controlled from a menu row: no trigger button renders. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (!controlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [filename, setFilename] = useState('linear-pad-project');
  const titleId = useId();
  const filenameId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  // The filename field is the one thing to change here, so open straight into it.
  useFocusTrap(open, panelRef, {
    onEscape: () => setOpen(false),
    initialFocusSelector: '.project-dialog__input',
  });

  if (!getState) return null;

  const save = () => {
    const raw = filename.replace(/[/\\:*?"<>|]/g, '').trim();
    const name = raw || 'linear-pad-project';
    const state = getState();
    if (state) downloadProjectState(state, `${name}.json`);
    setOpen(false);
  };

  return (
    <>
      {controlled ? null : (
        <Tooltip label="Export as a local JSON file (not the cloud Saved canvases list)">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Export project as JSON file"
            aria-haspopup="dialog"
            aria-expanded={open}
            className="project-action-btn save-project-trigger flex items-center gap-1 rounded-md border border-edge px-2 py-1 text-ink2 hover:bg-panel2 transition-colors active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span className={chromeText.sm}>Export</span>
          </button>
        </Tooltip>
      )}
      {open && (
        <div
          className="project-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center bg-bg/70 p-4 backdrop-blur-md"
          onClick={() => setOpen(false)}
        >
          <div
            ref={panelRef}
            className="project-dialog w-full max-w-sm overflow-hidden rounded-3xl border border-edge bg-[var(--surface-glass)] shadow-theme-xl ring-1 ring-accent/10 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center gap-2 border-b border-edge bg-panel/40 px-4 py-3">
              <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent text-[var(--accent-contrast)] shadow-theme-sm">
                <Download className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3
                  id={titleId}
                  className={`project-dialog__title font-semibold text-ink ${chromeText.base}`}
                >
                  Export project
                </h3>
                <p className={`truncate text-ink3 ${chromeText.xs}`}>
                  Downloads a local JSON file — this is not the cloud "Saved canvases" list.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-ink3 transition-colors hover:bg-panel2 hover:text-ink active:scale-95"
                aria-label="Close export project dialog"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </header>
            <div className="p-4">
              <div className="flex items-center justify-between">
                <label className="project-dialog__label block text-ink3" htmlFor={filenameId}>
                  <span className={chromeText.sm}>Filename</span>
                </label>
                <span className={cn('text-ink3 font-mono', chromeText['2xs'])}>
                  {filename.length}/80
                </span>
              </div>
              <div className="relative mt-1 flex items-center">
                <input
                  id={filenameId}
                  aria-label="Filename"
                  maxLength={80}
                  value={filename}
                  onChange={(e) => setFilename(e.target.value.replace(/[/\\:*?"<>|]/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isImeComposing(e)) save();
                  }}
                  className="project-dialog__input w-full rounded-xl border border-edge bg-panel2 pl-3 pr-14 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
                />
                <span className="pointer-events-none absolute right-3 select-none font-mono text-xs text-ink3">
                  .json
                </span>
              </div>
            </div>
            <div className="project-dialog__actions flex justify-end gap-2 border-t border-edge bg-panel/30 px-4 py-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="project-dialog__cancel rounded-xl border border-edge px-3 py-1.5 text-sm font-medium text-ink2 transition hover:bg-panel2 hover:text-ink active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                className="project-dialog__primary rounded-xl bg-accent px-3 py-1.5 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90 active:scale-95"
              >
                Download JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
