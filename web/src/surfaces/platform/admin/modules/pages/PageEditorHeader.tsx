import {
  CopyIcon,
  ExternalLinkIcon,
  EyeOffIcon,
  GlobeIcon,
  ListTreeIcon,
  Loader2Icon,
  PanelRightOpenIcon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { btnCls, dangerCls, primaryBtnCls, UnsavedPill } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';

interface PageEditorHeaderProps {
  draft: PageRecord;
  savedSlug: string;
  liveSlug: string | null;
  isHeroPage: boolean;
  isDirty: boolean;
  hasPendingChanges: boolean;
  blockDataValid: boolean;
  metadataValid: boolean;
  mutationBusy: boolean;
  interactionBusy: boolean;
  editorReadOnly: boolean;
  creating: boolean;
  saving: boolean;
  publishing: boolean;
  unpublishing: boolean;
  deleting: boolean;
  canCreatePage: boolean;
  canEditPage: boolean;
  canDeletePage: boolean;
  hasDetailHost: boolean;
  detailOpen: boolean;
  iconBtnCls: string;
  onJumpToBlocks: () => void;
  onOpenDetails: () => void;
  onDuplicate: () => void;
  onRequestDelete: () => void;
  onRequestPublish: () => void;
  onRequestUnpublish: () => void;
  onSave: () => void;
}

export function PageEditorHeader({
  draft,
  savedSlug,
  liveSlug,
  isHeroPage,
  isDirty,
  hasPendingChanges,
  blockDataValid,
  metadataValid,
  mutationBusy,
  interactionBusy,
  editorReadOnly,
  creating,
  saving,
  publishing,
  unpublishing,
  deleting,
  canCreatePage,
  canEditPage,
  canDeletePage,
  hasDetailHost,
  detailOpen,
  iconBtnCls,
  onJumpToBlocks,
  onOpenDetails,
  onDuplicate,
  onRequestDelete,
  onRequestPublish,
  onRequestUnpublish,
  onSave,
}: PageEditorHeaderProps) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-edge bg-panel px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <h2 className="min-w-0 truncate text-sm font-semibold text-ink">
            {draft.title || 'Untitled page'}
          </h2>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
              draft.published
                ? 'bg-[color:color-mix(in_srgb,var(--good)_15%,transparent)] text-good'
                : 'bg-panel2 text-ink3',
            )}
          >
            {draft.published ? 'Live' : 'Draft'}
          </span>
          {isHeroPage ? (
            <span className="rounded-full bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-accent">
              Used by the landing hero
            </span>
          ) : null}
          {isDirty ? <UnsavedPill /> : null}
          {mutationBusy ? (
            <span
              className="inline-flex items-center gap-1 text-xs font-semibold text-ink3"
              role="status"
              aria-live="polite"
            >
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {deleting
                ? 'Deleting…'
                : publishing
                  ? 'Publishing…'
                  : unpublishing
                    ? 'Unpublishing…'
                    : 'Saving…'}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-[11px] text-ink3">
          <span className="font-mono">/pages/{savedSlug || draft.slug}</span>
          {liveSlug ? null : (
            <>
              {' · '}
              <span>Publish this page to open its public URL.</span>
            </>
          )}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          tabIndex={0}
          type="button"
          className={cn(btnCls, 'xl:hidden')}
          onClick={onJumpToBlocks}
        >
          <ListTreeIcon className="h-3.5 w-3.5" aria-hidden="true" /> Edit blocks
        </button>
        {hasDetailHost ? (
          <button
            tabIndex={0}
            type="button"
            className={iconBtnCls}
            aria-label="Details"
            aria-pressed={detailOpen}
            title="Open this page's record in the details sidebar"
            onClick={onOpenDetails}
          >
            <PanelRightOpenIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
        {canCreatePage ? (
          <button
            tabIndex={interactionBusy || hasPendingChanges ? -1 : 0}
            type="button"
            className={iconBtnCls}
            aria-label="Duplicate page"
            disabled={interactionBusy || hasPendingChanges}
            title={hasPendingChanges ? 'Save page changes before duplicating' : 'Duplicate page'}
            onClick={onDuplicate}
          >
            {creating ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CopyIcon className="h-3.5 w-3.5" />
            )}
          </button>
        ) : null}
        {canDeletePage ? (
          <button
            tabIndex={interactionBusy ? -1 : 0}
            type="button"
            className={cn(dangerCls, 'min-h-11 min-w-11 justify-center px-2 sm:min-h-8 sm:min-w-8')}
            aria-label="Delete page"
            title="Delete page"
            disabled={interactionBusy}
            onClick={onRequestDelete}
          >
            {deleting ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2Icon className="h-3.5 w-3.5" />
            )}
          </button>
        ) : null}
        {/* No disabled stand-in when the page is unpublished: a styled
            span is skipped by the keyboard and its `title` never reaches
            assistive tech. The line under the title says why the link
            is missing, inside the reading order. */}
        {liveSlug ? (
          <a
            className={btnCls}
            href={`${publicAppUrl()}/pages/${encodeURIComponent(liveSlug)}`}
            target="_blank"
            rel="noreferrer"
            aria-label="View live page"
          >
            <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" /> View live
          </a>
        ) : null}
        {canEditPage ? (
          draft.published ? (
            <button
              tabIndex={interactionBusy || isDirty || !blockDataValid ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={interactionBusy || isDirty || !blockDataValid}
              title={
                !blockDataValid
                  ? 'Fix invalid block JSON before unpublishing'
                  : isDirty
                    ? 'Save page changes before unpublishing'
                    : undefined
              }
              onClick={onRequestUnpublish}
            >
              {unpublishing ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <EyeOffIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Unpublish
            </button>
          ) : (
            <button
              tabIndex={interactionBusy || isDirty || !blockDataValid || !metadataValid ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={interactionBusy || isDirty || !blockDataValid || !metadataValid}
              title={
                !blockDataValid
                  ? 'Fix invalid block JSON before publishing'
                  : !metadataValid
                    ? 'Add a title and valid page slug before publishing'
                    : isDirty
                      ? 'Save page changes before publishing'
                      : undefined
              }
              onClick={onRequestPublish}
            >
              {publishing ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <GlobeIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Publish
            </button>
          )
        ) : null}
        {canEditPage ? (
          <button
            tabIndex={editorReadOnly || !isDirty || !blockDataValid || !metadataValid ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={editorReadOnly || !isDirty || !blockDataValid || !metadataValid}
            onClick={onSave}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}{' '}
            Save
          </button>
        ) : null}
      </div>
    </header>
  );
}
