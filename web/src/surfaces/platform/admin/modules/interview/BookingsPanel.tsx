import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarClockIcon,
  CheckCircle2Icon,
  DownloadIcon,
  Loader2Icon,
  RefreshCwIcon,
  SearchIcon,
  VideoIcon,
  XCircleIcon,
} from 'lucide-react';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { cn } from '@admin/lib/cn';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  listAdminBookings,
  runAdminBookingAction,
  type AdminBooking,
  type AdminBookingStatus,
} from './schedulingApi';
import {
  PAGE_SIZE,
  ReadOnlyNote,
  dateTimeLabel,
  filterFormStyle,
  splitGridStyle,
  statusTone,
  toLocalInput,
  type DirtyPanelProps,
} from './schedulingShared';
import { BOOKING_CSV_COLUMNS, INTERVIEW_CSV_CAP, walkPages } from './interviewCsv';

/** The scheduling list route caps a page at 100 rows. */
const BOOKING_CSV_CHUNK = 100;

const bookingKey = (row: AdminBooking) => row.id;

function bookingColumns(onSelect: (id: string) => void): readonly AdminColumn<AdminBooking>[] {
  return [
    {
      id: 'event',
      header: 'Event',
      className: 'max-w-48',
      // The table leaves a click on a control inside the row to that control,
      // so the title selects on its own (mouse, Enter or Space).
      cell: (row) => (
        <>
          <button
            tabIndex={0}
            type="button"
            className="w-full truncate text-left font-semibold text-ink"
            onClick={() => onSelect(row.id)}
          >
            {row.eventTitle}
          </button>
          <span className="block truncate text-[10px] text-ink3">
            {row.ownerName || row.ownerEmail || row.ownerProfileId}
          </span>
        </>
      ),
    },
    {
      id: 'invitee',
      header: 'Invitee',
      className: 'max-w-40 truncate',
      cell: (row) => <span title={row.inviteeEmail}>{row.inviteeName || row.inviteeEmail}</span>,
    },
    {
      id: 'starts',
      header: 'Starts',
      className: 'whitespace-nowrap',
      cell: (row) => dateTimeLabel(row.startsAt),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <span className={cn('rounded border px-1.5 py-0.5 text-[10px]', statusTone(row.status))}>
          {row.status.replace('_', ' ')}
        </span>
      ),
    },
  ];
}

type BookingLifecycleAction = 'cancel' | 'complete' | 'no_show' | 'reschedule';

type PendingBookingAction = {
  booking: AdminBooking;
  action: BookingLifecycleAction;
};

type BookingStartDraft = {
  bookingId: string;
  baseline: string;
  value: string;
};

/**
 * Confirm copy per lifecycle action.
 *
 * The dialog used to interpolate the raw enum, so cancelling a customer's
 * interview rendered the title "cancel booking?" and a confirm button labelled
 * "cancel" — directly beside `ConfirmDialog`'s own dismiss button, which is
 * always labelled "Cancel". Typed on the full union so a new action cannot fall
 * back to its raw token.
 */
const BOOKING_ACTION_COPY: Record<
  BookingLifecycleAction,
  { title: string; confirm: string; description: string }
> = {
  cancel: {
    title: 'Cancel this booking?',
    confirm: 'Cancel booking',
    description:
      'The invitee is emailed a cancellation notice and the slot is released. The booking is locked during the transition and the operation is audited.',
  },
  reschedule: {
    title: 'Reschedule this booking?',
    confirm: 'Reschedule booking',
    description:
      'The invitee is emailed the new time. The booking is locked during the transition and the operation is audited.',
  },
  complete: {
    title: 'Mark this booking completed?',
    confirm: 'Mark completed',
    description:
      'Completed is a terminal attendance outcome. The booking is locked during the transition and the operation is audited.',
  },
  no_show: {
    title: 'Mark this booking a no show?',
    confirm: 'Mark no show',
    description:
      'No show is a terminal attendance outcome. The booking is locked during the transition and the operation is audited.',
  },
};

const LIFECYCLE_LOCKED_NOTE = 'Only confirmed bookings can change.';

type BookingListAction =
  | { kind: 'search'; query: string }
  | { kind: 'status'; status: '' | AdminBookingStatus }
  | { kind: 'page'; page: number }
  | { kind: 'refresh' };

type BookingStatusFilter = {
  status: '' | AdminBookingStatus;
};

type BookingActionFloor = {
  saved: AdminBooking;
};

function bookingMatchesStatusFilter(booking: AdminBooking, filter: BookingStatusFilter) {
  return !filter.status || booking.status === filter.status;
}

function hasGenuinelyNewerBooking(candidate: AdminBooking, saved: AdminBooking) {
  const candidateUpdatedAt = Date.parse(candidate.updatedAt);
  const savedUpdatedAt = Date.parse(saved.updatedAt);
  if (!Number.isFinite(candidateUpdatedAt)) return false;
  return !Number.isFinite(savedUpdatedAt) || candidateUpdatedAt > savedUpdatedAt;
}

function mergeBookingActionLifecycle(fetched: AdminBooking, saved: AdminBooking): AdminBooking {
  return {
    ...fetched,
    startsAt: saved.startsAt,
    endsAt: saved.endsAt,
    status: saved.status,
    updatedAt: saved.updatedAt,
  };
}

function applyBookingToVisibleList(
  rows: AdminBooking[],
  total: number,
  booking: AdminBooking,
  filter: BookingStatusFilter,
) {
  const index = rows.findIndex((row) => row.id === booking.id);
  if (index < 0) return { rows, total };
  if (!bookingMatchesStatusFilter(booking, filter)) {
    return {
      rows: rows.filter((row) => row.id !== booking.id),
      total: Math.max(0, total - 1),
    };
  }
  const nextRows = [...rows];
  nextRows[index] = booking;
  return { rows: nextRows, total };
}

/**
 * A reload that raced an action can still carry the pre-action row. Each saved
 * action leaves a floor; a fetched row only replaces it when the server stamps
 * it genuinely newer.
 */
function reconcileFetchedBookingFloors(
  rows: AdminBooking[],
  total: number,
  floors: ReadonlyMap<string, BookingActionFloor>,
  filter: BookingStatusFilter,
) {
  let next = { rows, total };
  const advancedFloors = new Map<string, BookingActionFloor>();
  for (const [bookingId, floor] of floors) {
    const fetched = next.rows.find((row) => row.id === bookingId);
    if (!fetched) continue;
    if (hasGenuinelyNewerBooking(fetched, floor.saved)) {
      advancedFloors.set(bookingId, { saved: fetched });
      continue;
    }
    const merged = mergeBookingActionLifecycle(fetched, floor.saved);
    next = applyBookingToVisibleList(next.rows, next.total, merged, filter);
    advancedFloors.set(bookingId, { saved: merged });
  }
  return { ...next, advancedFloors };
}

export function BookingsPanel({
  onDirtyChange,
  onOpenSession,
}: DirtyPanelProps & {
  /** Opens the interview room a booking created, in the Sessions tab. */
  onOpenSession?: (sessionId: string) => void;
}) {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('interview', 'manage');
  const [rows, setRows] = useState<AdminBooking[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [status, setStatus] = useState<'' | AdminBookingStatus>('confirmed');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [startsAtDraft, setStartsAtDraft] = useState<BookingStartDraft | null>(null);
  const [pending, setPending] = useState<PendingBookingAction | null>(null);
  const [pendingSelectionId, setPendingSelectionId] = useState<string | null>(null);
  const [pendingListAction, setPendingListAction] = useState<BookingListAction | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const requestRef = useRef(0);
  const bookingActionFloorsRef = useRef(new Map<string, BookingActionFloor>());
  // Which search the rows on screen answer, so a failed load for a different
  // search clears them while a failed refresh of the same one keeps them.
  const shownQueryRef = useRef('');

  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const selectedStartsAt = selected ? toLocalInput(selected.startsAt) : '';
  const selectedStartDraft =
    selected &&
    startsAtDraft?.bookingId === selected.id &&
    startsAtDraft.baseline === selectedStartsAt
      ? startsAtDraft
      : null;
  const startsAt = selectedStartDraft?.value ?? selectedStartsAt;
  const dirty =
    Boolean(reason.trim()) ||
    Boolean(selectedStartDraft && selectedStartDraft.value !== selectedStartDraft.baseline);
  useUnsavedChangesWarning(dirty);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    const requestFloors = new Map(bookingActionFloorsRef.current);
    const filter = { status } satisfies BookingStatusFilter;
    const queryKey = JSON.stringify([appliedQuery, status, page]);
    let movingToAvailablePage = false;
    setLoading(true);
    setError('');
    try {
      const result = await listAdminBookings({
        start: page * PAGE_SIZE,
        end: (page + 1) * PAGE_SIZE,
        ...(appliedQuery ? { query: appliedQuery } : {}),
        ...(status ? { status } : {}),
      });
      if (request !== requestRef.current) return;
      // Cancelling the last booking on the last page leaves the offset past the
      // end: the page read "No bookings match" over a non-zero total.
      if (page > 0 && page * PAGE_SIZE >= result.total) {
        movingToAvailablePage = true;
        setPage(Math.max(0, Math.ceil(result.total / PAGE_SIZE) - 1));
        return;
      }
      const next = requestFloors.size
        ? reconcileFetchedBookingFloors(result.rows, result.total, requestFloors, filter)
        : {
            rows: result.rows,
            total: result.total,
            advancedFloors: new Map<string, BookingActionFloor>(),
          };
      for (const [bookingId, advancedFloor] of next.advancedFloors) {
        const requestFloor = requestFloors.get(bookingId);
        if (requestFloor && bookingActionFloorsRef.current.get(bookingId) === requestFloor) {
          bookingActionFloorsRef.current.set(bookingId, advancedFloor);
        }
      }
      shownQueryRef.current = queryKey;
      setRows(next.rows);
      setTotal(next.total);
      setSelectedId((current) =>
        current && next.rows.some((row) => row.id === current)
          ? current
          : (next.rows[0]?.id ?? null),
      );
    } catch (err) {
      if (request !== requestRef.current) return;
      if (shownQueryRef.current !== queryKey) {
        // The rows on screen answer another search; left there under the error
        // they would read as this one's result.
        shownQueryRef.current = queryKey;
        setRows([]);
        setTotal(0);
        setSelectedId(null);
      }
      setError(err instanceof Error ? err.message : 'Booking search failed');
    } finally {
      if (request === requestRef.current && !movingToAvailablePage) setLoading(false);
    }
  }, [appliedQuery, page, status]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  useEffect(() => {
    setReason('');
    setPending(null);
    setStartsAtDraft(null);
  }, [selected?.id, selectedStartsAt]);

  const [exporting, setExporting] = useState(false);
  /** Every booking matching the applied search and status, as CSV. */
  const exportBookings = async () => {
    setExporting(true);
    try {
      const walk = await walkPages(
        (start, end) =>
          listAdminBookings({
            start,
            end,
            ...(appliedQuery ? { query: appliedQuery } : {}),
            ...(status ? { status } : {}),
          }),
        INTERVIEW_CSV_CAP,
        BOOKING_CSV_CHUNK,
      );
      // The file is built here, so the audit row is the server's only trace;
      // no row, no file.
      await recordConsoleExport('interview_bookings', walk.rows.length, {
        q: appliedQuery,
        status,
      });
      downloadCsv('interview-bookings', BOOKING_CSV_COLUMNS, walk.rows);
      toast(
        walk.truncated
          ? `Exported the first ${walk.rows.length.toLocaleString()} of ${walk.total.toLocaleString()} bookings`
          : `Exported ${walk.rows.length.toLocaleString()} booking${walk.rows.length === 1 ? '' : 's'}`,
        walk.truncated ? 'info' : 'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Booking export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  const selectBooking = (id: string) => {
    if (id === selectedId) return;
    if (dirty) {
      setPendingSelectionId(id);
      return;
    }
    setSelectedId(id);
  };

  const discardBookingDraft = () => {
    setReason('');
    setPending(null);
    setStartsAtDraft(null);
  };

  const applyListAction = (action: BookingListAction) => {
    discardBookingDraft();
    if (action.kind === 'refresh') {
      void load();
      return;
    }
    if (action.kind === 'search') {
      const unchanged = page === 0 && appliedQuery === action.query;
      setPage(0);
      setAppliedQuery(action.query);
      if (unchanged) void load();
      return;
    }
    if (action.kind === 'status') {
      const unchanged = page === 0 && status === action.status;
      setPage(0);
      setStatus(action.status);
      if (unchanged) void load();
      return;
    }
    if (action.page === page) void load();
    else setPage(action.page);
  };

  const requestListAction = (action: BookingListAction) => {
    if (dirty) {
      setPendingListAction(action);
      return;
    }
    applyListAction(action);
  };

  const requestAction = (action: PendingBookingAction['action']) => {
    if (!canManage) return;
    if (!selected || reason.trim().length < 3) {
      toast('Add a reason of at least 3 characters before changing a booking.', 'bad');
      return;
    }
    if (action === 'reschedule' && (!startsAt || startsAt === selectedStartsAt)) {
      // Rescheduling onto the slot it already holds still emails the invitee a
      // "your interview moved" notice for a time that did not change.
      toast('Choose a new start time before rescheduling.', 'bad');
      return;
    }
    setPending({ booking: selected, action });
  };

  const lifecycleOpen = selected?.status === 'confirmed';
  const lifecycleDisabled = busy || loading || !canManage || !lifecycleOpen;
  const lifecycleTitle = !canManage
    ? 'Interview manage access required'
    : lifecycleOpen
      ? undefined
      : LIFECYCLE_LOCKED_NOTE;

  // Throws on failure: ConfirmDialog closes on a normal return, so a refused
  // cancel or reschedule dismissed the confirm as though it had gone through.
  const applyAction = async () => {
    if (!pending) return;
    const localDate = pending.action === 'reschedule' ? new Date(startsAt) : null;
    if (localDate && Number.isNaN(localDate.getTime())) {
      throw new Error('Choose a valid start time.');
    }
    setBusy(true);
    try {
      const result = await runAdminBookingAction(pending.booking.id, {
        action: pending.action,
        reason: reason.trim(),
        ...(localDate ? { startsAt: localDate.toISOString() } : {}),
      });
      if (!result.ok) throw new Error(result.error || 'Booking operation failed');
      const savedBooking = result.data.booking;
      const filter = { status } satisfies BookingStatusFilter;
      const next = applyBookingToVisibleList(rows, total, savedBooking, filter);
      bookingActionFloorsRef.current.set(savedBooking.id, { saved: savedBooking });
      setRows(next.rows);
      setTotal(next.total);
      setSelectedId((current) =>
        current && next.rows.some((row) => row.id === current)
          ? current
          : (next.rows[0]?.id ?? null),
      );
      setReason('');
      setPending(null);
      setStartsAtDraft(null);
      toast(
        pending.action === 'reschedule'
          ? 'Booking rescheduled and lifecycle notifications queued.'
          : `Booking marked ${pending.action === 'complete' ? 'completed' : pending.action.replace('_', ' ')}.`,
        'good',
      );
      void load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-0 flex-1 gap-3" style={splitGridStyle}>
      <section className="flex min-h-0 flex-col gap-2 overflow-y-auto">
        <form
          className="grid gap-2"
          style={filterFormStyle}
          onSubmit={(event) => {
            event.preventDefault();
            requestListAction({ kind: 'search', query: query.trim() });
          }}
        >
          <Field label="Invitee, owner, or event">
            <input
              className={inputCls}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search bookings"
            />
          </Field>
          <Field label="Status">
            <select
              className={inputCls}
              value={status}
              onChange={(event) => {
                requestListAction({
                  kind: 'status',
                  status: event.target.value as '' | AdminBookingStatus,
                });
              }}
            >
              <option value="">all</option>
              <option value="confirmed">confirmed</option>
              <option value="completed">completed</option>
              <option value="no_show">no show</option>
              <option value="canceled">canceled</option>
            </select>
          </Field>
          <button tabIndex={0} type="submit" className={cn(btnCls, 'self-end')}>
            <SearchIcon className="h-3.5 w-3.5" /> Search
          </button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] tabular-nums text-ink3">{total} bookings</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={exporting || loading || total === 0}
              title={`Download the bookings matching the current filters (up to ${INTERVIEW_CSV_CAP.toLocaleString()})`}
              onClick={() => void exportBookings()}
            >
              {exporting ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Export CSV
            </button>
            <button
              tabIndex={loading ? -1 : 0}
              type="button"
              className={btnCls}
              onClick={() => requestListAction({ kind: 'refresh' })}
              disabled={loading}
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
            </button>
          </div>
        </div>
        {error ? <ErrorRetry layout="banner" message={error} onRetry={() => void load()} /> : null}
        {loading ? (
          <LoadingLine as="p">Loading bookings…</LoadingLine>
        ) : !rows.length ? (
          <p className={consoleChrome.empty}>No bookings match these filters.</p>
        ) : (
          <AdminTable
            label="Bookings"
            rows={rows}
            columns={bookingColumns(selectBooking)}
            rowKey={bookingKey}
            activeKey={selectedId}
            onRowClick={(row) => selectBooking(row.id)}
            minWidth="40rem"
            className="rounded-xl border border-edge"
          />
        )}
        <Pager
          className="flex flex-wrap gap-2"
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          onPage={(next) => requestListAction({ kind: 'page', page: next })}
        />
      </section>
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
                onChange={(event) => setReason(event.target.value)}
                placeholder="Why is this change needed?"
              />
            </Field>
            <Field label="New start time" hint="Reschedule only; in your browser timezone.">
              <input
                className={inputCls}
                type="datetime-local"
                value={startsAt}
                disabled={busy || loading || !canManage}
                onChange={(event) => {
                  const value = event.target.value;
                  setStartsAtDraft(
                    value === selectedStartsAt
                      ? null
                      : { bookingId: selected.id, baseline: selectedStartsAt, value },
                  );
                }}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <button
                tabIndex={lifecycleDisabled ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={lifecycleDisabled}
                title={lifecycleTitle}
                onClick={() => requestAction('reschedule')}
              >
                <CalendarClockIcon className="h-3.5 w-3.5" /> Reschedule
              </button>
              <button
                tabIndex={lifecycleDisabled ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={lifecycleDisabled}
                title={lifecycleTitle}
                onClick={() => requestAction('complete')}
              >
                <CheckCircle2Icon className="h-3.5 w-3.5" /> Complete
              </button>
              <button
                tabIndex={lifecycleDisabled ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={lifecycleDisabled}
                title={lifecycleTitle}
                onClick={() => requestAction('no_show')}
              >
                No show
              </button>
              <button
                tabIndex={lifecycleDisabled ? -1 : 0}
                type="button"
                className={dangerCls}
                disabled={lifecycleDisabled}
                title={lifecycleTitle}
                onClick={() => requestAction('cancel')}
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
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={
          pending
            ? `${BOOKING_ACTION_COPY[pending.action].title.slice(0, -1)} — ${pending.booking.eventTitle} with ${pending.booking.inviteeName || pending.booking.inviteeEmail}?`
            : 'Change booking?'
        }
        description={
          pending
            ? BOOKING_ACTION_COPY[pending.action].description
            : 'The booking is locked during the transition and the operation is audited.'
        }
        confirmLabel={pending ? BOOKING_ACTION_COPY[pending.action].confirm : 'Confirm'}
        destructive={pending?.action === 'cancel'}
        onConfirm={applyAction}
      />
      <ConfirmDialog
        open={pendingSelectionId !== null}
        onClose={() => setPendingSelectionId(null)}
        title="Discard this booking action draft?"
        description="The operator reason and any unsaved reschedule time belong to the currently selected booking."
        confirmLabel="Discard and switch"
        destructive
        onConfirm={() => {
          if (!pendingSelectionId) return;
          discardBookingDraft();
          setSelectedId(pendingSelectionId);
        }}
      />
      <ConfirmDialog
        open={pendingListAction !== null}
        onClose={() => setPendingListAction(null)}
        title="Discard draft and reload bookings?"
        description="Refreshing, filtering, or paging can replace the selected booking. The current operator reason and reschedule time will be reset."
        confirmLabel="Discard and reload"
        destructive
        onConfirm={() => {
          if (!pendingListAction) return;
          applyListAction(pendingListAction);
        }}
      />
    </div>
  );
}
