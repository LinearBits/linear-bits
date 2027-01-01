import { type RefObject } from 'react';
import {
  Loader2Icon,
  MoreHorizontalIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SaveIcon,
} from 'lucide-react';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Popover } from '@admin/shell/overlays';
import { menuItemCls, type ConfigChange } from './configWorkbenchModel';
import { ConfigPublishDialog } from './ConfigFeatureAndPreviewPanels';

export function ConfigToolbarActions({
  loading,
  loadError,
  readOnly,
  saving,
  dirty,
  canSave,
  pendingCount,
  blockedReason,
  actionsOpen,
  actionsButtonRef,
  onSave,
  onToggleActions,
  onCloseActions,
  onRefresh,
  onRequestDiscard,
}: {
  loading: boolean;
  loadError: string;
  readOnly: boolean;
  saving: boolean;
  dirty: boolean;
  canSave: boolean;
  pendingCount: number;
  blockedReason: string;
  actionsOpen: boolean;
  actionsButtonRef: RefObject<HTMLButtonElement | null>;
  onSave: () => void;
  onToggleActions: () => void;
  onCloseActions: () => void;
  onRefresh: () => void;
  onRequestDiscard: () => void;
}) {
  return (
    <>
      <button
        type="button"
        tabIndex={0}
        className={dirty || saving ? primaryBtnCls : btnCls}
        disabled={!canSave}
        onClick={onSave}
        {...(blockedReason ? { title: blockedReason } : {})}
      >
        {saving ? (
          <Loader2Icon className="h-3 w-3 animate-spin" />
        ) : (
          <SaveIcon className="h-3 w-3" />
        )}
        {loading
          ? 'Loading…'
          : loadError
            ? 'Unavailable'
            : readOnly
              ? 'View only'
              : dirty
                ? `Save changes${pendingCount ? ` (${pendingCount})` : ''}`
                : 'Saved'}
      </button>
      <button
        ref={actionsButtonRef}
        type="button"
        tabIndex={0}
        className={btnCls}
        aria-haspopup="menu"
        aria-expanded={actionsOpen}
        onClick={onToggleActions}
      >
        <MoreHorizontalIcon className="h-3.5 w-3.5" /> Actions
      </button>
      <Popover
        open={actionsOpen}
        onClose={onCloseActions}
        anchorRef={actionsButtonRef}
        role="menu"
        label="Configuration actions"
        className="w-[min(17rem,calc(100vw-1rem))] p-1"
      >
        <button
          type="button"
          tabIndex={0}
          role="menuitem"
          className={menuItemCls}
          aria-disabled={loading || saving || dirty}
          onClick={() => {
            if (loading || saving || dirty) return;
            onCloseActions();
            onRefresh();
          }}
        >
          <RefreshCwIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            <span className="block font-semibold text-ink">Refresh configuration</span>
            <span className="block text-[10px] text-ink3">Re-read config and flag status</span>
          </span>
        </button>
        <button
          type="button"
          tabIndex={0}
          role="menuitem"
          className={menuItemCls}
          aria-disabled={saving || !dirty}
          onClick={() => {
            if (saving || !dirty) return;
            onCloseActions();
            onRequestDiscard();
          }}
        >
          <RotateCcwIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            <span className="block font-semibold text-ink">Discard draft</span>
            <span className="block text-[10px] text-ink3">Restore the stored values</span>
          </span>
        </button>
      </Popover>
    </>
  );
}

export function ConfigDialogs({
  confirmOpen,
  saving,
  pendingChanges,
  saveNote,
  discardConfirmOpen,
  changeCount,
  onCloseConfirm,
  onPublish,
  onCloseDiscard,
  onDiscard,
}: {
  confirmOpen: boolean;
  saving: boolean;
  pendingChanges: ConfigChange[];
  saveNote: string;
  discardConfirmOpen: boolean;
  changeCount: number;
  onCloseConfirm: () => void;
  onPublish: () => void;
  onCloseDiscard: () => void;
  onDiscard: () => void;
}) {
  return (
    <>
      <ConfigPublishDialog
        open={confirmOpen}
        saving={saving}
        pendingChanges={pendingChanges}
        saveNote={saveNote}
        onClose={onCloseConfirm}
        onPublish={onPublish}
      />
      <ConfirmDialog
        open={discardConfirmOpen}
        onClose={onCloseDiscard}
        title="Discard configuration changes?"
        description={`${changeCount} unpublished change${changeCount === 1 ? '' : 's'} will be restored to the stored values.`}
        confirmLabel="Discard changes"
        destructive
        onConfirm={onDiscard}
      />
    </>
  );
}
