import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Loader2Icon,
  SaveIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react';
import { btnCls, dangerCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import type { AdminPlanTemplate } from './planTemplatesApi';
import type { PendingAction } from './planTemplatesHelpers';

interface PlanTemplateActionBarProps {
  readonly canEdit: boolean;
  readonly creating: boolean;
  readonly selected: AdminPlanTemplate | null;
  readonly saving: boolean;
  readonly reordering: boolean;
  readonly dirty: boolean;
  readonly canPublish: boolean;
  readonly publishBlocked: string;
  readonly canSave: boolean;
  readonly onSave: () => void;
  readonly onPendingAction: (action: PendingAction) => void;
}

export function PlanTemplateActionBar({
  canEdit,
  creating,
  selected,
  saving,
  reordering,
  dirty,
  canPublish,
  publishBlocked,
  canSave,
  onSave,
  onPendingAction,
}: PlanTemplateActionBarProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-edge pt-2.5">
      {canEdit ? (
        <>
          <button
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            disabled={!canSave}
            onClick={onSave}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}
            {creating ? 'Create draft' : 'Save changes'}
          </button>
          {!creating && selected?.status === 'draft' ? (
            <>
              <button
                tabIndex={!canPublish || reordering ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={!canPublish || reordering}
                title={publishBlocked || 'Publish this template to learners'}
                onClick={() => onPendingAction('publish')}
              >
                <SendIcon className="h-3.5 w-3.5" /> Publish
              </button>
              <button
                tabIndex={dirty || selected.isFreeSet || reordering ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={dirty || selected.isFreeSet || reordering}
                onClick={() => onPendingAction('archive')}
              >
                <ArchiveIcon className="h-3.5 w-3.5" /> Archive
              </button>
            </>
          ) : null}
          {!creating && selected?.status === 'published' ? (
            <button
              tabIndex={dirty || selected.isFreeSet || reordering ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={dirty || selected.isFreeSet || reordering}
              onClick={() => onPendingAction('archive')}
            >
              <ArchiveIcon className="h-3.5 w-3.5" /> Archive
            </button>
          ) : null}
          {!creating && selected?.status === 'archived' ? (
            <button
              tabIndex={reordering ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={reordering}
              onClick={() => onPendingAction('restore')}
            >
              <ArchiveRestoreIcon className="h-3.5 w-3.5" /> Restore to draft
            </button>
          ) : null}
          {!creating && selected && selected.status !== 'published' && !selected.isFreeSet ? (
            <button
              tabIndex={dirty || selected.referencedPlanCount > 0 || reordering ? -1 : 0}
              type="button"
              className={dangerCls}
              disabled={dirty || selected.referencedPlanCount > 0 || reordering}
              onClick={() => onPendingAction('delete')}
            >
              <Trash2Icon className="h-3.5 w-3.5" /> Delete
            </button>
          ) : null}
        </>
      ) : null}
      {selected?.isFreeSet ? (
        <span className="rounded-full border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-accent">
          Free practice source · protected from archive/delete
        </span>
      ) : null}
    </div>
  );
}
