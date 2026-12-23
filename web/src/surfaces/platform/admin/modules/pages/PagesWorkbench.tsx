import { useCallback, useRef, useState } from 'react';
import {
  CircleHelpIcon,
  EyeIcon,
  FileTextIcon,
  KeyboardIcon,
  ListTreeIcon,
  SaveIcon,
  XIcon,
} from 'lucide-react';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { Popover } from '@admin/shell/overlays';
import { PagesModule } from './PagesModule';

const WORKFLOW = [
  {
    title: 'Choose a page',
    detail:
      'Filter the library by live or draft, then open a page. A live page is locked until you unpublish it.',
    icon: ListTreeIcon,
  },
  {
    title: 'Save the draft',
    detail: 'Review the inline preview and save before publishing.',
    icon: SaveIcon,
  },
  {
    title: 'Publish when ready',
    detail:
      'Publishing makes the latest saved version public. To edit it again, unpublish first — the page stays offline until you republish.',
    icon: EyeIcon,
  },
] as const;

export function PagesWorkbench() {
  const [helpOpen, setHelpOpen] = useState(false);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    helpButtonRef.current?.focus();
  }, []);

  const helpButton = (
    <>
      <span className="hidden items-center gap-1 text-[11px] text-ink3 md:inline-flex">
        <KeyboardIcon className="h-3.5 w-3.5" aria-hidden="true" /> ⌘/Ctrl+S saves
      </span>
      <button
        tabIndex={0}
        ref={helpButtonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={helpOpen}
        onClick={() => setHelpOpen((open) => !open)}
        className={btnCls}
      >
        <CircleHelpIcon className="h-3.5 w-3.5 text-accent" /> Publishing help
      </button>
    </>
  );

  return (
    <div className="admin-workbench-shell relative bg-bg" data-admin-layout="panels">
      <ModuleHeader
        icon={FileTextIcon}
        title="Pages & Docs"
        subtitle="Block pages, drafts, and publishing"
        accent="#fb7185"
        actions={helpButton}
      />
      <Popover
        open={helpOpen}
        onClose={closeHelp}
        anchorRef={helpButtonRef}
        label="Publishing guide"
        className="w-[min(22rem,calc(100vw-1rem))] p-3 text-start"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink">Publishing workflow</p>
          <button
            tabIndex={0}
            type="button"
            aria-label="Close publishing help"
            onClick={closeHelp}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-ink3 transition hover:bg-panel2 hover:text-ink"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <ol className="mt-2 space-y-1.5">
          {WORKFLOW.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className="flex gap-2 rounded-lg bg-[color:color-mix(in_srgb,var(--surface-2)_55%,transparent)] p-2"
              >
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink2" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-ink">
                    {index + 1}. {step.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4 text-ink3">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-[11px] font-semibold text-ink2">Before publishing</p>
        <ul className="mt-1 grid list-disc gap-x-4 gap-y-0.5 ps-4 text-[11px] leading-4 text-ink3 sm:grid-cols-2">
          <li>Use a short, unique URL slug.</li>
          <li>Add a summary for search.</li>
          <li>Check blocks in the preview.</li>
          <li>Open the live page once published.</li>
        </ul>
      </Popover>

      <div className="admin-workbench-shell__body p-3">
        <section
          className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden rounded-lg border border-edge bg-panel"
          aria-label="Page publishing workspace"
        >
          <PagesModule />
        </section>
      </div>
    </div>
  );
}
