import { ConfirmDialog } from '@admin/shell/overlays';
import type { InterviewSessionPatch } from './interviewOpsApi';
import type { PendingDiscard } from './interviewWorkbenchTabs';

export function InterviewConfirmDialogs({
  pendingDiscard,
  onCloseDiscard,
  onConfirmDiscard,
  confirmBulkEnd,
  checkedActiveCount,
  onCloseBulkEnd,
  onConfirmBulkEnd,
  confirmGuestLink,
  onCloseGuestLink,
  confirmLifecycle,
  sessionEnded,
  onCloseLifecycle,
  onPatch,
}: {
  pendingDiscard: PendingDiscard | null;
  onCloseDiscard: () => void;
  onConfirmDiscard: (pending: PendingDiscard) => void;
  confirmBulkEnd: boolean;
  checkedActiveCount: number;
  onCloseBulkEnd: () => void;
  onConfirmBulkEnd: () => Promise<void>;
  confirmGuestLink: boolean;
  onCloseGuestLink: () => void;
  confirmLifecycle: boolean;
  sessionEnded: boolean;
  onCloseLifecycle: () => void;
  onPatch: (patch: InterviewSessionPatch, successMessage: string) => Promise<string | null>;
}) {
  return (
    <>
      <ConfirmDialog
        open={pendingDiscard !== null}
        onClose={onCloseDiscard}
        title="Discard unsaved review?"
        description="Your reviewer notes or recommendation have not been saved."
        confirmLabel={
          pendingDiscard?.kind === 'navigate' ? 'Discard and leave' : 'Discard and switch'
        }
        destructive
        onConfirm={() => {
          const next = pendingDiscard;
          onCloseDiscard();
          if (next) onConfirmDiscard(next);
        }}
      />
      <ConfirmDialog
        open={confirmBulkEnd}
        onClose={onCloseBulkEnd}
        title={`End ${checkedActiveCount} session${checkedActiveCount === 1 ? '' : 's'}?`}
        description="Each room closes for everyone and is stamped with an end time. Sessions are ended one at a time; a failure does not stop the others."
        confirmLabel="End sessions"
        destructive
        onConfirm={onConfirmBulkEnd}
      />
      <ConfirmDialog
        open={confirmGuestLink}
        onClose={onCloseGuestLink}
        title="Enable the guest link?"
        description="Anyone holding the room link can join this session without an invitation."
        confirmLabel="Enable guest link"
        onConfirm={async () => {
          const error = await onPatch({ guest_link_enabled: true }, 'Guest link enabled');
          if (error) throw new Error(error);
        }}
      />
      <ConfirmDialog
        open={confirmLifecycle}
        onClose={onCloseLifecycle}
        title={sessionEnded ? 'Reopen this session?' : 'End this session?'}
        description={
          sessionEnded
            ? 'Participants can rejoin and the canvas becomes live again.'
            : 'The room closes for everyone and the session is stamped with an end time.'
        }
        confirmLabel={sessionEnded ? 'Reopen session' : 'End session'}
        destructive={!sessionEnded}
        onConfirm={async () => {
          const error = await onPatch(
            { status: sessionEnded ? 'active' : 'ended' },
            sessionEnded ? 'Session reopened' : 'Session ended',
          );
          if (error) throw new Error(error);
        }}
      />
    </>
  );
}
