import { type RefObject } from 'react';
import { EyeIcon, LockIcon, PenLineIcon } from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { PageRenderer } from '@linearbits/shared/blocks/PageRenderer';
import { blockRegistry } from '@linearbits/shared/blocks/registry';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { SummaryBlockEditor } from '@admin/modules/content/SummaryBlockEditor';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { findBlockInRoot, PageBlockComposer } from './blockEditorForms';
import { freshBlockId, validPageSlug } from './pagesHelpers';

interface PageEditorPaneProps {
  editorPaneRef: RefObject<HTMLElement | null>;
  draft: PageRecord;
  revisionConflict: string;
  interactionBusy: boolean;
  editorReadOnly: boolean;
  canEditPage: boolean;
  isHeroPage: boolean;
  blockDataValid: boolean;
  pageComposeMode: 'preview' | 'blockEditor';
  selectedBlock: BlockNode | null;
  onReloadPage: () => void;
  onUpdateDraft: (next: PageRecord) => void;
  onToggleComposeMode: () => void;
  onAddBlock: (pluginId: string) => void;
  onComposerChange: (
    nextNodes: BlockNode[],
    nextSelectedId: (prev: string | null) => string | null,
  ) => void;
}

export function PageEditorPane({
  editorPaneRef,
  draft,
  revisionConflict,
  interactionBusy,
  editorReadOnly,
  canEditPage,
  isHeroPage,
  blockDataValid,
  pageComposeMode,
  selectedBlock,
  onReloadPage,
  onUpdateDraft,
  onToggleComposeMode,
  onAddBlock,
  onComposerChange,
}: PageEditorPaneProps) {
  return (
    <section
      ref={editorPaneRef}
      tabIndex={-1}
      aria-label="Page editor"
      className="min-h-0 min-w-0 bg-[color:color-mix(in_srgb,var(--bg)_40%,transparent)] p-4 xl:overflow-y-auto"
    >
      <PageContainer size="small" className="space-y-4 px-0 sm:px-0">
        {revisionConflict ? (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] p-2 text-xs text-ink2"
            role="alert"
          >
            <span>{revisionConflict}</span>
            <button
              tabIndex={interactionBusy ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={interactionBusy}
              onClick={onReloadPage}
            >
              Discard my changes and reload
            </button>
          </div>
        ) : null}
        {draft.published ? (
          <p className="flex items-start gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-ink2">
            <LockIcon className="mt-0.5 h-3 w-3 shrink-0 text-good" aria-hidden="true" />
            <span>
              This page is live, so its content is locked. Unpublish it to edit — the page goes
              offline until you republish it.
            </span>
          </p>
        ) : !canEditPage ? (
          <p className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-[11px] text-ink3">
            You have read-only access to this page.
          </p>
        ) : null}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
          <Field label="Title">
            <input
              className={inputCls}
              value={draft.title}
              disabled={editorReadOnly}
              aria-invalid={!draft.title.trim()}
              onChange={(e) => onUpdateDraft({ ...draft, title: e.target.value })}
            />
          </Field>
          <div>
            <Field label="Slug">
              <input
                className={cn(inputCls, 'font-mono')}
                value={draft.slug}
                disabled={editorReadOnly}
                aria-invalid={!validPageSlug(draft.slug)}
                aria-describedby="page-slug-help"
                onChange={(e) => onUpdateDraft({ ...draft, slug: e.target.value })}
              />
            </Field>
            <p
              id="page-slug-help"
              className={cn(
                'mt-1 text-[11px]',
                validPageSlug(draft.slug) ? 'text-ink3' : 'text-bad',
              )}
            >
              Use lowercase letters, numbers, and single hyphens.
              {isHeroPage
                ? ' The landing hero points at this slug — renaming it blanks the public homepage hero.'
                : ''}
            </p>
          </div>
        </div>
        <Field label="Summary">
          <SummaryBlockEditor
            value={draft.summary ?? ''}
            disabled={editorReadOnly}
            minHeightClass="min-h-[56px]"
            placeholder="Short description for listings"
            onChange={(summary) => onUpdateDraft({ ...draft, summary })}
          />
        </Field>
        <section className="overflow-hidden rounded-lg border border-edge bg-panel">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                {pageComposeMode === 'blockEditor' ? 'Block Editor' : 'Preview'}
              </p>
              <p className="text-[11px] text-ink3">Links stay inside Admin</p>
            </div>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              // Only entering the editor needs a writable page: publishing,
              // or opening a live page, from the block editor otherwise
              // left the way back to the preview disabled.
              disabled={pageComposeMode === 'preview' && (editorReadOnly || !blockDataValid)}
              aria-pressed={pageComposeMode === 'blockEditor'}
              onClick={onToggleComposeMode}
            >
              {pageComposeMode === 'blockEditor' ? (
                <EyeIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <PenLineIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {pageComposeMode === 'blockEditor' ? 'Show Preview' : 'Write in Block Editor'}
            </button>
          </header>
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface-2)_45%,transparent)] px-3 py-2">
            <span className={cn(consoleChrome.metaLabel, 'me-1')}>Add block</span>
            {blockRegistry.map((b) => (
              <button
                tabIndex={editorReadOnly || !blockDataValid ? -1 : 0}
                key={b.id}
                type="button"
                className={cn(btnCls, 'min-h-7 px-2 text-[11px]')}
                disabled={editorReadOnly || !blockDataValid}
                onClick={() => onAddBlock(b.id)}
              >
                + {b.title}
              </button>
            ))}
            {selectedBlock ? (
              <p className="basis-full text-[11px] text-ink3">
                {selectedBlock.pluginId === 'container'
                  ? 'New blocks are added inside the selected container.'
                  : 'New blocks are added after the selected block.'}
              </p>
            ) : null}
          </div>
          <div className="p-3">
            {pageComposeMode === 'blockEditor' ? (
              <PageBlockComposer
                key={draft.id}
                root={draft.content.root}
                readOnly={editorReadOnly}
                makeId={freshBlockId}
                onChange={(nextNodes) => {
                  onComposerChange(nextNodes, (prev) =>
                    prev && findBlockInRoot(nextNodes, prev) ? prev : (nextNodes[0]?.id ?? null),
                  );
                }}
              />
            ) : (
              <PageRenderer nodes={draft.content.root} mode="edit" />
            )}
          </div>
        </section>
      </PageContainer>
    </section>
  );
}
