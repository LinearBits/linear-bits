import { RefreshCwIcon } from 'lucide-react';
import { btnCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { countLabel } from '@/lib/utils/plural';

export function MemoryRoomDotsFooter({
  missingAssetKey,
  hasAspect,
  alignedNow,
  canEdit,
  allPlaced,
  factsCount,
  placedCount,
  onPlateAlignedChange,
  reason,
  onReasonChange,
  note,
  onNoteChange,
  saving,
  clearBlocked,
  saveError,
  conflict,
  onReload,
}: {
  missingAssetKey: boolean;
  hasAspect: boolean;
  alignedNow: boolean;
  canEdit: boolean;
  allPlaced: boolean;
  factsCount: number;
  placedCount: number;
  onPlateAlignedChange: (checked: boolean) => void;
  reason: string;
  onReasonChange: (value: string) => void;
  note: string;
  onNoteChange: (value: string) => void;
  saving: boolean;
  clearBlocked: boolean;
  saveError: string;
  conflict: boolean;
  onReload: () => void;
}) {
  return (
    <div className="space-y-2 border-t border-edge pt-3">
      {missingAssetKey ? (
        <p role="alert" className="text-[11px] text-warn">
          This room has no published asset key, so there is no plate revision to pin dots to.
          Placements cannot be saved until the painting is published.
        </p>
      ) : null}
      {hasAspect ? null : (
        <p role="alert" className="text-[11px] text-warn">
          The painting’s dimensions are not known yet, so the board cannot be shaped to match it.
          Placement stays locked until it loads — a percentage read off a box that is the wrong
          shape points at the wrong part of the picture.
        </p>
      )}
      <label className="flex items-start gap-2 rounded-lg border border-edge bg-panel px-3 py-2 text-xs font-medium text-ink">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={alignedNow}
          disabled={!canEdit || !allPlaced}
          onChange={(event) => onPlateAlignedChange(event.target.checked)}
        />
        <span className="min-w-0">
          Plate matches the spec
          <span className="block text-[10px] font-normal text-ink3">
            {allPlaced
              ? 'Every cue has an authored dot, so the decode panel can drop the “approximate” label.'
              : `Available once all ${countLabel(factsCount, 'cue')} are placed — ${placedCount} so far.`}
          </span>
        </span>
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Operation reason" hint="3-500 characters, recorded in the audit log.">
          <input
            className={inputCls}
            value={reason}
            maxLength={500}
            placeholder="Why these dots are being placed"
            disabled={saving || !canEdit}
            onChange={(event) => onReasonChange(event.target.value)}
          />
        </Field>
        <Field
          label="Plate note (optional)"
          hint="Stays on the plate for the next operator. Never shown to learners."
        >
          <input
            className={inputCls}
            value={note}
            maxLength={500}
            placeholder="What is hard to find in this painting"
            disabled={saving || !canEdit}
            onChange={(event) => onNoteChange(event.target.value)}
          />
        </Field>
      </div>
      {clearBlocked ? (
        <p className="text-[11px] text-warn">Clearing every dot needs delete access.</p>
      ) : null}
      {saveError ? (
        <p role="alert" className="text-xs text-bad">
          {saveError}
        </p>
      ) : null}
      {conflict ? (
        <button tabIndex={0} type="button" className={btnCls} onClick={onReload}>
          <RefreshCwIcon className="h-3.5 w-3.5" /> Reload placements
        </button>
      ) : null}
      {!canEdit ? (
        <p className="text-[11px] text-ink3">Content edit access is required to place dots.</p>
      ) : null}
    </div>
  );
}

export function MemoryRoomDotsConfirmDialogs({
  roomLabel,
  pendingClear,
  onCloseClear,
  onConfirmClear,
  pendingDiscard,
  onCloseDiscard,
  onConfirmDiscard,
}: {
  roomLabel: string;
  pendingClear: boolean;
  onCloseClear: () => void;
  onConfirmClear: () => Promise<void>;
  pendingDiscard: boolean;
  onCloseDiscard: () => void;
  onConfirmDiscard: () => void;
}) {
  return (
    <>
      {pendingClear ? (
        <ConfirmDialog
          open
          onClose={onCloseClear}
          title={`Clear every dot on ${roomLabel}?`}
          description="Deletes the placements for every revision of this plate. Nobody can regenerate them — the coordinates only exist because an operator looked at the painting."
          confirmLabel="Clear dots"
          destructive
          onConfirm={onConfirmClear}
        />
      ) : null}
      {pendingDiscard ? (
        <ConfirmDialog
          open
          onClose={onCloseDiscard}
          title="Discard unsaved dot placements?"
          description="These coordinates exist nowhere else yet. Closing now loses them."
          confirmLabel="Discard and close"
          destructive
          onConfirm={onConfirmDiscard}
        />
      ) : null}
    </>
  );
}
