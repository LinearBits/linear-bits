import { CopyIcon, UploadIcon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Sheet } from '@admin/shell/overlays';
import { ResourceForm } from './ResourceForm';
import { ResourceImportPanel } from './ResourceImportPanel';
import { resourceIcon, singularLabel } from './dataUi';
import { EXPORT_MAX_ROWS, type ExportFormat } from './resourceExport';
import {
  bulkDeleteResource,
  deleteResource,
  rowKey,
  type ResourceMeta,
  type ResourceRow,
} from './resourceApi';

export function ResourceExplorerDialogs({
  meta,
  editingLabel,
  sheetOpen,
  editing,
  importOpen,
  confirmRow,
  confirmBulk,
  selectedIds,
  confirmExport,
  total,
  confirmDiscard,
  onCloseSheet,
  onForceCloseSheet,
  onCopyRowJson,
  onFormDirtyChange,
  onRequestDeleteRow,
  onCloseImport,
  onImported,
  onCloseConfirmRow,
  onRowDeleted,
  onCloseConfirmBulk,
  onBulkDeleted,
  onCloseConfirmExport,
  onConfirmExport,
  onCloseConfirmDiscard,
  onConfirmDiscard,
  onReload,
}: {
  meta: ResourceMeta | undefined;
  editingLabel: string;
  sheetOpen: boolean;
  editing: ResourceRow | null;
  importOpen: boolean;
  confirmRow: ResourceRow | null;
  confirmBulk: boolean;
  selectedIds: Set<string>;
  confirmExport: ExportFormat | null;
  total: number;
  confirmDiscard: boolean;
  onCloseSheet: () => void;
  onForceCloseSheet: () => void;
  onCopyRowJson: () => void;
  onFormDirtyChange: (dirty: boolean) => void;
  onRequestDeleteRow: (row: ResourceRow) => void;
  onCloseImport: () => void;
  onImported: (count: number) => void;
  onCloseConfirmRow: () => void;
  onRowDeleted: (meta: ResourceMeta, deletedKey: string) => void;
  onCloseConfirmBulk: () => void;
  onBulkDeleted: (deletedCount: number, attemptedCount: number) => void;
  onCloseConfirmExport: () => void;
  onConfirmExport: (format: ExportFormat) => void;
  onCloseConfirmDiscard: () => void;
  onConfirmDiscard: () => void;
  onReload: () => void;
}) {
  return (
    <>
      {meta ? (
        <Sheet
          open={sheetOpen}
          onClose={onCloseSheet}
          icon={resourceIcon(meta.icon)}
          title={editingLabel}
          description={meta.name}
          bodyClassName="flex flex-col overflow-hidden p-0"
          headerActions={
            editing ? (
              <button tabIndex={0} type="button" className={btnCls} onClick={onCopyRowJson}>
                <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" /> Copy JSON
              </button>
            ) : undefined
          }
        >
          <ResourceForm
            key={editing ? `${meta.name}:${rowKey(meta, editing)}` : `${meta.name}:new`}
            meta={meta}
            initial={editing}
            onSaved={() => {
              onForceCloseSheet();
              onReload();
            }}
            onCancel={onCloseSheet}
            onDirtyChange={onFormDirtyChange}
            {...(editing ? { onRequestDelete: () => onRequestDeleteRow(editing) } : {})}
          />
        </Sheet>
      ) : null}

      {meta?.canImport ? (
        <Sheet
          open={importOpen}
          onClose={onCloseImport}
          icon={UploadIcon}
          title={`Import ${meta.label.toLowerCase()}`}
          description={meta.name}
        >
          <ResourceImportPanel key={meta.name} meta={meta} onImported={onImported} />
        </Sheet>
      ) : null}

      {meta && confirmRow ? (
        <ConfirmDialog
          open={confirmRow !== null}
          onClose={onCloseConfirmRow}
          title={`Delete this ${singularLabel(meta.label).toLowerCase()}?`}
          description={`${rowKey(meta, confirmRow)} from ${meta.name}. Anything referencing this row through a cascading foreign key goes with it, and a row another table still references is refused outright. This cannot be undone.`}
          confirmLabel="Delete"
          confirmText="delete"
          destructive
          onConfirm={async () => {
            const deletedKey = rowKey(meta, confirmRow);
            const res = await deleteResource(meta.name, deletedKey);
            if (!res.ok) throw new Error(res.error);
            onRowDeleted(meta, deletedKey);
          }}
        />
      ) : null}

      {meta && confirmBulk ? (
        <ConfirmDialog
          key={[...selectedIds].join()}
          open={confirmBulk}
          onClose={onCloseConfirmBulk}
          // `meta.label` is already plural ("Users"), so a single row read
          // "Delete 1 users?".
          title={`Delete ${selectedIds.size} ${(selectedIds.size === 1
            ? singularLabel(meta.label)
            : meta.label
          ).toLowerCase()}?`}
          description={`${countLabel(selectedIds.size, 'row')} from ${meta.name}. All or nothing — one row blocked by a foreign key cancels the whole delete, and nothing is removed. This cannot be undone.`}
          confirmLabel={`Delete ${selectedIds.size}`}
          confirmText={`delete ${selectedIds.size}`}
          destructive
          onConfirm={async () => {
            const res = await bulkDeleteResource(meta.name, Array.from(selectedIds));
            if (!res.ok) throw new Error(res.error);
            onBulkDeleted(res.data.deleted, selectedIds.size);
          }}
        />
      ) : null}

      {confirmExport ? (
        <ConfirmDialog
          open
          onClose={onCloseConfirmExport}
          title={`Export the first ${EXPORT_MAX_ROWS.toLocaleString()} rows?`}
          description={`${total.toLocaleString()} rows match this query`}
          confirmLabel={`Export ${EXPORT_MAX_ROWS.toLocaleString()}`}
          onConfirm={() => onConfirmExport(confirmExport)}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDiscard}
        onClose={onCloseConfirmDiscard}
        title="Discard unsaved changes?"
        description="Your edits have not been saved. Discard them and close this form?"
        confirmLabel="Discard changes"
        destructive
        onConfirm={onConfirmDiscard}
      />
    </>
  );
}
