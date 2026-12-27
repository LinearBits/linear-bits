import { BadgeCheckIcon, Loader2Icon } from 'lucide-react';
import { btnCls, dangerCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import {
  ROOM_RESET_REASONS,
  SCENE_PUBLISH_REASONS,
  SCENE_UNPUBLISH_REASONS,
} from '@admin/shell/forms/readyReasons';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { MemoryRoomDotsDialog } from './MemoryRoomDotsDialog';
import {
  MEMORY_ROOM_STATUS_ACTION,
  MEMORY_ROOM_STATUS_LABEL,
  validateMemoryRoomReason,
  type MemoryRoomPublishStatus,
} from './memoryRoomsApi';
import { STATUS_CONSEQUENCE, STATUS_ICON, type AdminRoomProblem } from './memoryRoomDraft';

/** The plate whose decode dots are open in the placement tool. */
export type PendingDotPlacement = {
  problem: AdminRoomProblem;
  room: ProblemMemoryRoom;
  label: string;
};

/** The room a lifecycle transition is being confirmed for. */
export type PendingStatusChange = {
  problem: AdminRoomProblem;
  roomId: string;
  roomLabel: string;
  from: MemoryRoomPublishStatus;
  to: MemoryRoomPublishStatus;
  expectedVersion: number;
  statusNote: string;
};

export function MemoryRoomsDialogs({
  pendingReset,
  resetReason,
  resetSaving,
  resetError,
  onResetReasonChange,
  onCancelReset,
  onConfirmReset,
  pendingStatus,
  statusReason,
  statusSaving,
  statusError,
  onStatusReasonChange,
  onStatusNoteChange,
  onCancelStatus,
  onConfirmStatus,
  pendingDots,
  canEdit,
  canDelete,
  onCloseDots,
  pendingRefresh,
  onCancelRefresh,
  onConfirmRefresh,
}: {
  pendingReset: AdminRoomProblem | null;
  resetReason: string;
  resetSaving: boolean;
  resetError: string;
  onResetReasonChange: (value: string) => void;
  onCancelReset: () => void;
  onConfirmReset: () => void;
  pendingStatus: PendingStatusChange | null;
  statusReason: string;
  statusSaving: boolean;
  statusError: string;
  onStatusReasonChange: (value: string) => void;
  onStatusNoteChange: (value: string) => void;
  onCancelStatus: () => void;
  onConfirmStatus: () => void;
  pendingDots: PendingDotPlacement | null;
  canEdit: boolean;
  canDelete: boolean;
  onCloseDots: () => void;
  pendingRefresh: boolean;
  onCancelRefresh: () => void;
  onConfirmRefresh: () => Promise<void>;
}) {
  return (
    <>
      {pendingReset ? (
        <Dialog
          open
          onClose={onCancelReset}
          confirmDismiss={() => !resetSaving}
          title={`Reset ${pendingReset.title} memory rooms?`}
          description="Clears every publication state, reorder, and default override for this problem. Every room goes back to published, in the natural catalog order."
          footer={
            <>
              <button
                tabIndex={resetSaving ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={resetSaving}
                onClick={onCancelReset}
              >
                Cancel
              </button>
              <button
                tabIndex={0}
                type="button"
                className={dangerCls}
                disabled={resetSaving || Boolean(validateMemoryRoomReason(resetReason))}
                onClick={onConfirmReset}
              >
                {resetSaving ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null}
                Reset to defaults
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="Operation reason" hint="3-500 characters.">
              <input
                className={inputCls}
                value={resetReason}
                maxLength={500}
                autoFocus
                placeholder="Why: reset to defaults"
                disabled={resetSaving}
                onChange={(event) => onResetReasonChange(event.target.value)}
              />
            </Field>
            <ReasonPicks
              reasons={ROOM_RESET_REASONS}
              value={resetReason}
              disabled={resetSaving}
              onPick={onResetReasonChange}
            />
            {resetError ? (
              <p role="alert" className="text-xs text-bad">
                {resetError}
              </p>
            ) : null}
          </div>
        </Dialog>
      ) : null}
      {pendingStatus ? (
        <Dialog
          open
          onClose={onCancelStatus}
          confirmDismiss={() => !statusSaving}
          icon={STATUS_ICON[pendingStatus.to]}
          title={`${MEMORY_ROOM_STATUS_ACTION[pendingStatus.to]} ${pendingStatus.roomLabel}?`}
          description={`${pendingStatus.problem.title} — ${STATUS_CONSEQUENCE[pendingStatus.to]}`}
          footer={
            <>
              <button
                tabIndex={statusSaving ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={statusSaving}
                onClick={onCancelStatus}
              >
                Cancel
              </button>
              <button
                tabIndex={0}
                type="button"
                className={primaryBtnCls}
                disabled={statusSaving || Boolean(validateMemoryRoomReason(statusReason))}
                onClick={onConfirmStatus}
              >
                {statusSaving ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BadgeCheckIcon className="h-3.5 w-3.5" />
                )}
                {MEMORY_ROOM_STATUS_ACTION[pendingStatus.to]}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-[11px] text-ink3">
              {MEMORY_ROOM_STATUS_LABEL[pendingStatus.from]} →{' '}
              {MEMORY_ROOM_STATUS_LABEL[pendingStatus.to]}
            </p>
            <Field label="Operation reason" hint="3-500 characters, recorded in the audit log.">
              <input
                className={inputCls}
                value={statusReason}
                maxLength={500}
                autoFocus
                placeholder={`Why: ${MEMORY_ROOM_STATUS_ACTION[pendingStatus.to].toLowerCase()}`}
                disabled={statusSaving}
                onChange={(event) => onStatusReasonChange(event.target.value)}
              />
            </Field>
            <ReasonPicks
              reasons={
                pendingStatus.to === 'published' ? SCENE_PUBLISH_REASONS : SCENE_UNPUBLISH_REASONS
              }
              value={statusReason}
              disabled={statusSaving}
              onPick={onStatusReasonChange}
            />
            <Field
              label="Status note (optional)"
              hint="Stays on the room for the next operator. Never shown to learners."
            >
              <input
                className={inputCls}
                value={pendingStatus.statusNote}
                maxLength={500}
                placeholder="What a reviewer should look at, or why it was pulled"
                disabled={statusSaving}
                onChange={(event) => onStatusNoteChange(event.target.value)}
              />
            </Field>
            {statusError ? (
              <p role="alert" className="text-xs text-bad">
                {statusError}
              </p>
            ) : null}
          </div>
        </Dialog>
      ) : null}
      {pendingDots ? (
        <MemoryRoomDotsDialog
          itemId={pendingDots.problem.itemId}
          problemTitle={pendingDots.problem.title}
          pluginId={pendingDots.problem.pluginId}
          room={pendingDots.room}
          roomLabel={pendingDots.label}
          canEdit={canEdit}
          canDelete={canDelete}
          onClose={onCloseDots}
        />
      ) : null}
      {pendingRefresh ? (
        <ConfirmDialog
          open
          onClose={onCancelRefresh}
          title="Discard unsaved memory-room changes?"
          description="Refreshing reloads the server values and discards every unsaved room edit and operation reason."
          confirmLabel="Discard and refresh"
          destructive
          onConfirm={onConfirmRefresh}
        />
      ) : null}
    </>
  );
}
