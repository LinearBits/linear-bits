import { plural } from '@/lib/utils/plural';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloadIcon, Loader2Icon, RefreshCwIcon, SearchIcon } from 'lucide-react';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { AdminTable } from '@admin/shell/AdminTable';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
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
  filterFormStyle,
  splitGridStyle,
  toLocalInput,
  type DirtyPanelProps,
} from './schedulingShared';
import { BOOKING_CSV_COLUMNS, INTERVIEW_CSV_CAP, walkPages } from './interviewCsv';
import {
  BOOKING_ACTION_COPY,
  LIFECYCLE_LOCKED_NOTE,
  applyBookingToVisibleList,
  bookingColumns,
  bookingKey,
  reconcileFetchedBookingFloors,
  type BookingActionFloor,
  type BookingListAction,
  type BookingStartDraft,
  type BookingStatusFilter,
  type PendingBookingAction,
} from './bookingsHelpers';
import { BookingDetailPane } from './BookingDetailPane';

/** The scheduling list route caps a page at 100 rows. */
const BOOKING_CSV_CHUNK = 100;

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
  const [clearedOnError, setClearedOnError] = useState(false);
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
      setClearedOnError(false);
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
        setClearedOnError(true);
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
  }, [selected?.id]);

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
          <span className="text-[11px] tabular-nums text-ink3">
            {total.toLocaleString()} {plural(total, 'booking')}
          </span>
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
        ) : clearedOnError && error && !rows.length ? null : !rows.length ? (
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
      <BookingDetailPane
        selected={selected}
        canManage={canManage}
        busy={busy}
        loading={loading}
        lifecycleOpen={lifecycleOpen}
        lifecycleDisabled={lifecycleDisabled}
        lifecycleTitle={lifecycleTitle}
        reason={reason}
        startsAt={startsAt}
        onOpenSession={onOpenSession}
        onReasonChange={setReason}
        onStartsAtChange={(value) => {
          if (!selected) return;
          setStartsAtDraft(
            value === selectedStartsAt
              ? null
              : { bookingId: selected.id, baseline: selectedStartsAt, value },
          );
        }}
        onRequestAction={requestAction}
      />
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
