import type { RefObject } from 'react';
import type { EntityApi, NotifyTone, PlatformHost } from '../host';
import type { EntityAction, EntityRecord, EntitySurface } from '../module';
import { rowsSpec } from './entityRows';
import { renderFieldCell } from './entityTableHelpers';
import { EntityFormSheet } from './EntityFormSheet';
import { ConfirmDialog } from './Sheet';

export function EntityRecordFieldsGrid<R extends EntityRecord>({
  surface,
  record,
  refLabels,
}: {
  readonly surface: EntitySurface;
  readonly record: R;
  readonly refLabels: ReadonlyMap<string, string>;
}) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
      {surface.fields
        .filter((field) => field.detail !== false)
        .map((field) => (
          <div
            key={field.key}
            className={`min-w-0 space-y-1 break-words ${rowsSpec(field) ? 'col-span-full' : ''}`}
          >
            <dt className="text-xs font-medium text-ink3">{field.label}</dt>
            <dd className="text-sm text-ink">
              {renderFieldCell(field, record, refLabels, 'detail')}
            </dd>
          </div>
        ))}
    </dl>
  );
}

export interface EntityTableDialogsProps<R extends EntityRecord> {
  readonly surface: EntitySurface;
  readonly sheet:
    | { readonly kind: 'closed' }
    | { readonly kind: 'detail'; readonly record: R }
    | { readonly kind: 'create' }
    | { readonly kind: 'edit'; readonly record: R };
  readonly effectiveApi: EntityApi<R> | undefined;
  readonly host: PlatformHost | null;
  readonly newButtonRef: RefObject<HTMLButtonElement | null>;
  readonly deleteTarget: R | null;
  readonly deleting: boolean;
  readonly pendingAction: { readonly action: EntityAction; readonly record: R } | null;
  readonly actionBusy: boolean;
  readonly recordLabel: (record: R) => string;
  readonly notify: (message: string, tone?: NotifyTone) => void;
  readonly onCloseSheet: () => void;
  readonly onSaved: (saved: R, verb: string) => void;
  readonly onConfirmDelete: () => void;
  readonly onCloseDelete: () => void;
  readonly onConfirmAction: () => void;
  readonly onCloseAction: () => void;
}

export function EntityTableDialogs<R extends EntityRecord>({
  surface,
  sheet,
  effectiveApi,
  host,
  newButtonRef,
  deleteTarget,
  deleting,
  pendingAction,
  actionBusy,
  recordLabel,
  notify,
  onCloseSheet,
  onSaved,
  onConfirmDelete,
  onCloseDelete,
  onConfirmAction,
  onCloseAction,
}: EntityTableDialogsProps<R>) {
  return (
    <>
      {(sheet.kind === 'create' || sheet.kind === 'edit') && effectiveApi && (
        <EntityFormSheet
          mode={sheet.kind}
          surface={surface}
          record={sheet.kind === 'edit' ? sheet.record : undefined}
          api={effectiveApi}
          host={host}
          restoreFocusTo={sheet.kind === 'create' ? newButtonRef : undefined}
          onClose={onCloseSheet}
          onSaved={onSaved}
          onError={(msg) => notify(msg, 'error')}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${surface.noun}?`}
        body={`This permanently removes ${deleteTarget ? recordLabel(deleteTarget) : surface.noun}.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={onConfirmDelete}
        onClose={onCloseDelete}
      />
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.action.label ?? ''}
        body={pendingAction?.action.confirm ?? ''}
        confirmLabel={pendingAction?.action.label ?? 'Confirm'}
        tone={pendingAction?.action.danger ? 'danger' : 'primary'}
        busy={actionBusy}
        onConfirm={onConfirmAction}
        onClose={onCloseAction}
      />
    </>
  );
}
