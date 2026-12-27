import { publicAppUrl } from '@linearbits/shared/api/config';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { HERO_NOTICE, pageBlanks } from './pagesHelpers';

export type PendingDiscard =
  { kind: 'open'; id: string; forceReload: boolean } | { kind: 'create' };

export interface PendingBlockRemoval {
  id: string;
  label: string;
  nestedCount: number;
}

interface PageConfirmDialogsProps {
  draft: PageRecord | null;
  isHeroPage: boolean;
  canEditPage: boolean;
  canDeletePage: boolean;
  confirmPublish: boolean;
  confirmUnpublish: boolean;
  confirmDelete: boolean;
  pendingDiscard: PendingDiscard | null;
  pendingBlockRemoval: PendingBlockRemoval | null;
  onClosePublish: () => void;
  onConfirmPublish: () => Promise<void>;
  onCloseUnpublish: () => void;
  onConfirmUnpublish: () => Promise<void>;
  onCloseDelete: () => void;
  onConfirmDelete: () => Promise<void>;
  onCloseDiscard: () => void;
  onConfirmDiscard: (next: PendingDiscard) => void;
  onCloseBlockRemoval: () => void;
  onConfirmBlockRemoval: (id: string) => void;
}

export function PageConfirmDialogs({
  draft,
  isHeroPage,
  canEditPage,
  canDeletePage,
  confirmPublish,
  confirmUnpublish,
  confirmDelete,
  pendingDiscard,
  pendingBlockRemoval,
  onClosePublish,
  onConfirmPublish,
  onCloseUnpublish,
  onConfirmUnpublish,
  onCloseDelete,
  onConfirmDelete,
  onCloseDiscard,
  onConfirmDiscard,
  onCloseBlockRemoval,
  onConfirmBlockRemoval,
}: PageConfirmDialogsProps) {
  const blanks = draft && confirmPublish ? pageBlanks(draft.content.root, draft.summary) : [];
  return (
    <>
      {draft && canEditPage ? (
        <>
          <ConfirmDialog
            open={confirmPublish}
            onClose={onClosePublish}
            title="Publish this page?"
            description={`“${draft.title}” becomes public at ${publicAppUrl()}/pages/${draft.slug} for every visitor.`}
            confirmLabel="Publish page"
            onConfirm={onConfirmPublish}
          >
            {blanks.length > 0 ? (
              <p role="note" className="m-0 text-xs text-warn">
                {`Visitors will see ${blanks.length === 1 ? '1 blank' : `${blanks.length} blanks`} from the template: ${blanks.slice(0, 3).join('; ')}${blanks.length > 3 ? '; and more' : ''}.`}
              </p>
            ) : null}
          </ConfirmDialog>
          <ConfirmDialog
            open={confirmUnpublish}
            onClose={onCloseUnpublish}
            title="Unpublish this page?"
            // Front-loaded: the shell truncates a dialog description to one
            // line, so the visitor-facing consequence has to come first.
            description={`${publicAppUrl()}/pages/${draft.slug} starts returning 404 for visitors.${isHeroPage ? ` ${HERO_NOTICE}` : ''}`}
            confirmLabel="Unpublish page"
            onConfirm={onConfirmUnpublish}
          />
        </>
      ) : null}

      {draft && canDeletePage ? (
        <ConfirmDialog
          key={draft.id}
          open={confirmDelete}
          onClose={onCloseDelete}
          title="Delete this page?"
          description={`${draft.published ? `This page is LIVE at ${publicAppUrl()}/pages/${draft.slug} and will start returning 404 for visitors. ` : ''}This permanently removes “${draft.title}” (/pages/${draft.slug}). This cannot be undone.${isHeroPage ? ` ${HERO_NOTICE}` : ''}`}
          confirmLabel="Delete"
          confirmText={draft.slug}
          destructive
          onConfirm={onConfirmDelete}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDiscard !== null}
        onClose={onCloseDiscard}
        title="Discard unsaved page changes?"
        description="The edits you have not saved on this page are lost."
        confirmLabel="Discard and continue"
        destructive
        onConfirm={() => {
          const next = pendingDiscard;
          onCloseDiscard();
          if (next) onConfirmDiscard(next);
        }}
      />

      <ConfirmDialog
        open={pendingBlockRemoval !== null}
        onClose={onCloseBlockRemoval}
        title={
          pendingBlockRemoval
            ? `Remove ${pendingBlockRemoval.label} and ${pendingBlockRemoval.nestedCount} nested ${pendingBlockRemoval.nestedCount === 1 ? 'block' : 'blocks'}?`
            : ''
        }
        description="The nested blocks are removed with it. Nothing is saved until you press Save."
        confirmLabel="Remove blocks"
        destructive
        onConfirm={() => {
          const next = pendingBlockRemoval;
          onCloseBlockRemoval();
          if (next) onConfirmBlockRemoval(next.id);
        }}
      />
    </>
  );
}
