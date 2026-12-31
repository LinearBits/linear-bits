import { useId, useRef, useState } from 'react';
import { DownloadIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import {
  DialogShortcutHint,
  LivePreviewBlock,
  QuickFillChips,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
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
            tabIndex={0}
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Export project as JSON file"
            aria-haspopup="dialog"
            aria-expanded={open}
            className="project-action-btn save-project-trigger flex items-center gap-1 rounded-md border border-border-control bg-control px-2 py-1 text-foreground-light hover:border-border-control-hover hover:bg-surface-200 hover:text-ink transition-colors active:scale-95"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span className={chromeText.sm}>Export</span>
          </button>
        </Tooltip>
      )}
      {open && (
        <div
          className="project-dialog-backdrop fixed inset-0 z-[var(--z-modal,100)] flex items-center justify-center bg-bg/70 p-4 backdrop-blur-md motion-safe:animate-fade-in"
          onClick={() => setOpen(false)}
        >
          <div
            ref={panelRef}
            className="project-dialog w-full max-w-sm overflow-hidden rounded-lg border border-border-overlay bg-overlay shadow-theme-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center gap-2 border-b border-border-default bg-surface-75 px-4 py-3">
              <span className="grid h-8 w-8 place-items-center rounded-md border border-border-default bg-surface-200 text-ink">
                <DownloadIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3
                  id={titleId}
                  className={`project-dialog__title font-semibold text-ink ${chromeText.base}`}
                >
                  Export project
                </h3>
                <p className={`truncate text-foreground-lighter ${chromeText.xs}`}>
                  Downloads a local JSON file — this is not the cloud "Saved canvases" list.
                </p>
              </div>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-md text-foreground-lighter transition-colors hover:bg-surface-200 hover:text-ink active:scale-95"
                aria-label="Close export project dialog"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </header>
            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <label
                  className="project-dialog__label inline-flex items-center gap-1.5 text-foreground-light"
                  htmlFor={filenameId}
                >
                  <span className={chromeText.sm}>Filename</span>
                  <SyntaxClauseChip>.json</SyntaxClauseChip>
                </label>
                <span className={cn('text-foreground-lighter font-mono', chromeText['2xs'])}>
                  {filename.length}/80
                </span>
              </div>
              <div className="relative flex items-center">
                <input
                  id={filenameId}
                  aria-label="Filename"
                  maxLength={80}
                  value={filename}
                  onChange={(e) => setFilename(e.target.value.replace(/[/\\:*?"<>|]/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isImeComposing(e)) save();
                  }}
                  className="project-dialog__input w-full rounded-md border border-border-control bg-field pl-3 pr-14 py-2 font-mono text-sm text-ink outline-none focus:border-border-brand"
                />
                <span className="pointer-events-none absolute right-3 select-none font-mono text-xs text-foreground-lighter">
                  .json
                </span>
              </div>
              <QuickFillChips
                label="Suggested filenames"
                activeValue={filename}
                onPick={setFilename}
                options={[
                  { label: 'system-design', value: 'system-design' },
                  { label: 'architecture-draft', value: 'architecture-draft' },
                  { label: 'study-notes', value: 'study-notes' },
                ]}
              />
              <LivePreviewBlock label="Export file">
                <code className="font-mono text-xs text-ink">
                  {filename.replace(/[/\\:*?"<>|]/g, '').trim() || 'linear-pad-project'}.json
                </code>
              </LivePreviewBlock>
            </div>
            <div className="project-dialog__actions flex items-center justify-end gap-2 border-t border-border-default bg-surface-75 px-4 py-3">
              <DialogShortcutHint keys={['enter']} label="to download" className="me-auto" />
              <button
                tabIndex={0}
                type="button"
                onClick={() => setOpen(false)}
                className="project-dialog__cancel rounded-md border border-border-control bg-control px-3 py-1.5 text-sm font-medium text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink active:scale-95"
              >
                Cancel
              </button>
              <button
                tabIndex={0}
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
