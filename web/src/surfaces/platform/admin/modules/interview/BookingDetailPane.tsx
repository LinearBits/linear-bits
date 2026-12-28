import { CalendarClockIcon, CheckCircle2Icon, VideoIcon, XCircleIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, dangerCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import type { AdminBooking } from './schedulingApi';
import { ReadOnlyNote, dateTimeLabel } from './schedulingShared';
import { LIFECYCLE_LOCKED_NOTE, type PendingBookingAction } from './bookingsHelpers';

export function BookingDetailPane({
  selected,
  canManage,
  busy,
  loading,
  lifecycleOpen,
  lifecycleDisabled,
  lifecycleTitle,
  reason,
  startsAt,
  onOpenSession,
  onReasonChange,
  onStartsAtChange,
  onRequestAction,
}: {
  selected: AdminBooking | null;
  canManage: boolean;
  busy: boolean;
  loading: boolean;
  lifecycleOpen: boolean;
  lifecycleDisabled: boolean;
  lifecycleTitle: string | undefined;
  reason: string;
  startsAt: string;
  onOpenSession?: ((sessionId: string) => void) | undefined;
  onReasonChange: (value: string) => void;
  onStartsAtChange: (value: string) => void;
  onRequestAction: (action: PendingBookingAction['action']) => void;
}) {
  return (
    <section className="min-h-0 overflow-auto rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_30%,transparent)] p-3">
      {!selected ? (
        <p className={consoleChrome.empty}>Select a booking to manage its lifecycle.</p>
      ) : (
        <div className="space-y-3 text-xs">
          <div>
            <p className="text-sm font-semibold text-ink">{selected.eventTitle}</p>
            <p className="text-[11px] text-ink3">
              {selected.inviteeName} · {selected.inviteeEmail}
            </p>
          </div>
          <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-1 rounded-lg border border-edge p-2 text-[11px]">
            <dt className="text-ink3">Owner</dt>
            <dd className="break-all text-ink2">
              {selected.ownerName || selected.ownerEmail || selected.ownerProfileId}
            </dd>
            <dt className="text-ink3">Starts</dt>
            <dd className="text-ink2">{dateTimeLabel(selected.startsAt)}</dd>
            <dt className="text-ink3">Timezone</dt>
            <dd className="text-ink2">{selected.inviteeTimezone}</dd>
            <dt className="text-ink3">Updated</dt>
            <dd className="text-ink2">{stampedTime(selected.updatedAt)}</dd>
          </dl>
          {selected.interviewSessionId && onOpenSession ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => onOpenSession(selected.interviewSessionId)}
            >
              <VideoIcon className="h-3.5 w-3.5" /> Open interview session
            </button>
          ) : null}
          {!canManage ? (
            <ReadOnlyNote>change a booking</ReadOnlyNote>
          ) : !lifecycleOpen ? (
            <p className="text-[11px] text-ink3">{LIFECYCLE_LOCKED_NOTE}</p>
          ) : null}
          <Field
            label="Operator reason"
            required
            hint="Saved in operation history with before and after values."
          >
            <textarea
              className={cn(inputCls, 'min-h-16')}
              value={reason}
              maxLength={500}
              disabled={busy || loading || !canManage}
              onChange={(event) => onReasonChange(event.target.value)}
              placeholder="Why is this change needed?"
            />
          </Field>
          <Field label="New start time" hint="Reschedule only; in your browser timezone.">
            <input
              className={inputCls}
              type="datetime-local"
              value={startsAt}
              disabled={busy || loading || !canManage}
              onChange={(event) => onStartsAtChange(event.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              tabIndex={lifecycleDisabled ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={lifecycleDisabled}
              title={lifecycleTitle}
              onClick={() => onRequestAction('reschedule')}
            >
              <CalendarClockIcon className="h-3.5 w-3.5" /> Reschedule
            </button>
            <button
              tabIndex={lifecycleDisabled ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={lifecycleDisabled}
              title={lifecycleTitle}
              onClick={() => onRequestAction('complete')}
            >
              <CheckCircle2Icon className="h-3.5 w-3.5" /> Complete
            </button>
            <button
              tabIndex={lifecycleDisabled ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={lifecycleDisabled}
              title={lifecycleTitle}
              onClick={() => onRequestAction('no_show')}
            >
              No show
            </button>
            <button
              tabIndex={lifecycleDisabled ? -1 : 0}
              type="button"
              className={dangerCls}
              disabled={lifecycleDisabled}
              title={lifecycleTitle}
              onClick={() => onRequestAction('cancel')}
            >
              <XCircleIcon className="h-3.5 w-3.5" /> Cancel
            </button>
          </div>
          <p className="text-[11px] text-ink3">
            Cancel and reschedule notify the invitee; completed and no show are terminal.
          </p>
        </div>
      )}
    </section>
  );
}
