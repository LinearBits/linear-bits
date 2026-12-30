import { dayKey } from '@/store/persistence/activity';
import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheckIcon,
  ChevronRightIcon,
  SearchIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { ExportMenu } from '@linearbits/design/ui/ExportMenu';
import { cn } from '@/lib/utils/cn';
import { Button } from '@linearbits/shared/ui/formControls';
import { Pager } from '@linearbits/shared/ui/Pager';
import { type CalendlyBooking, type CalendlyEventType } from '@/platform';
import { BookingDetailSheet } from './BookingDetailSheet';
import {
  BOOKING_STATUS_META,
  CalAvatar,
  CalChip,
  CalEmpty,
  CalList,
  CalLoading,
  InterviewBadge,
  TextInput,
  browserTimezone,
  formatFullInZone,
} from './calendlyUi';
import { PAST_BOOKINGS_PER_PAGE, useBookingsList } from './useBookingsList';

/** Fallback focus target for the detail sheet: stable across every booking
 * mutation, unlike a booking row that can move sections (Upcoming → Past) or
 * disappear from the current search/page out from under the closing sheet. */
const BOOKINGS_SEARCH_INPUT_ID = 'bookings-search-input';

const BookingRow = memo(function BookingRow({
  booking,
  eventType,
  selected,
  onOpen,
}: {
  booking: CalendlyBooking;
  eventType: CalendlyEventType | undefined;
  selected: boolean;
  onOpen: (b: CalendlyBooking, trigger: HTMLElement) => void;
}) {
  const tz = browserTimezone();
  const dimmed = booking.status === 'canceled' || booking.status === 'no_show';
  const company = eventType?.jobCompany ?? '';
  const linkedInterview = Boolean(booking.interviewSessionId);
  const badge = BOOKING_STATUS_META[booking.status];
  const when = formatFullInZone(booking.startsAt, tz);

  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        onClick={(e) => onOpen(booking, e.currentTarget)}
        data-testid={`booking-row-${booking.id}`}
        aria-current={selected || undefined}
        className={cn(
          'group flex w-full items-center gap-3 px-3 py-2.5 text-left transition sm:px-4',
          'hover:bg-panel2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
          selected && 'bg-panel2',
        )}
      >
        <CalAvatar
          name={booking.inviteeName || 'Guest'}
          seed={booking.inviteeEmail || booking.id}
          className={cn('h-8 w-8', dimmed && 'opacity-60')}
        />
        <div className={cn('min-w-0 flex-1', dimmed && 'opacity-70')}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-sm font-semibold text-ink">
              {booking.inviteeName || 'Guest'}
            </span>
            {badge ? <CalChip tone={badge.tone}>{badge.label}</CalChip> : null}
            {linkedInterview ? <InterviewBadge label="Interview ready" /> : null}
          </div>
          <p className="truncate text-xs text-ink3">
            <span className="sm:hidden">{when}</span>
            {eventType ? (
              <>
                <span className="sm:hidden" aria-hidden>
                  {' · '}
                </span>
                {eventType.title}
              </>
            ) : null}
            {company || booking.jobId ? ` · ${company || 'Linked job'}` : ''}
          </p>
        </div>
        <span className="hidden w-44 shrink-0 text-right text-xs tabular-nums text-ink2 sm:block">
          {when}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="h-4 w-4 shrink-0 text-ink3 transition group-hover:translate-x-0.5 group-hover:text-ink"
        />
      </button>
    </li>
  );
});

function SectionLabel({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="mb-1.5 flex items-center gap-1.5 px-0.5 text-xs font-semibold text-ink2">
      {title}
      <span className="font-medium tabular-nums text-ink3">{count}</span>
    </h3>
  );
}

type StatusFilter = 'all' | 'upcoming' | 'completed' | 'canceled';

export function BookingsList({
  canWrite = true,
  selectedId: selectedIdProp,
  onSelect,
}: {
  canWrite?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
}) {
  const {
    loading,
    loadError,
    retry,
    bookings,
    hasOlderBookings,
    etMap,
    actionError,
    onCancel,
    onAttendance,
    onPrepInterview,
    onOpenInterview,
    query,
    setQuery,
    linkedOnly,
    setLinkedOnly,
    filteredBookings,
    upcoming,
    past,
    pastPage,
    setPastPage,
    pastPageCount,
    pastPageItems,
  } = useBookingsList(canWrite);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  // The past pager belongs to the unfiltered list. A Completed or Canceled
  // tab that reuses a deep page shows an empty list while the pager says
  // page N of 1.
  useEffect(() => {
    setPastPage(0);
  }, [statusFilter, setPastPage]);
  const [uncontrolledId, setUncontrolledId] = useState<string | null>(null);
  const selectedId = selectedIdProp !== undefined ? selectedIdProp : uncontrolledId;
  const selected = bookings.find((b) => b.id === selectedId) ?? null;
  const openTriggerRef = useRef<HTMLElement | null>(null);
  const setSelectedId = onSelect ?? setUncontrolledId;
  const openBooking = useCallback(
    (booking: CalendlyBooking, trigger: HTMLElement) => {
      openTriggerRef.current = trigger;
      setSelectedId(booking.id);
    },
    [setSelectedId],
  );

  const completedCount = useMemo(
    () => filteredBookings.filter((b) => b.status === 'completed').length,
    [filteredBookings],
  );
  const canceledCount = useMemo(
    () => filteredBookings.filter((b) => b.status === 'canceled').length,
    [filteredBookings],
  );

  const exportRows = () =>
    [...displayedUpcoming, ...filteredPast].map((b) => ({
      'Booking ID': b.id,
      'Starts At (UTC)': b.startsAt,
      'Ends At (UTC)': b.endsAt,
      'Invitee Name': b.inviteeName || '',
      'Invitee Email': b.inviteeEmail,
      Status: b.status,
      'Event Title': etMap.get(b.eventTypeId)?.title ?? '',
      'Interview Session ID': b.interviewSessionId || '',
    }));

  if (loading) return <CalLoading />;

  if (loadError) {
    return (
      <CalEmpty
        icon={<TriangleAlertIcon />}
        title="Couldn’t load your bookings"
        body="Something went wrong loading your bookings. Check your connection and try again."
        action={
          <Button variant="ghost" size="sm" onClick={retry}>
            Try again
          </Button>
        }
      />
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <CalEmpty
          icon={<CalendarCheckIcon />}
          title="No bookings yet"
          body="When someone reserves a slot from one of your event-type links, it shows up here."
        />
        {!canWrite ? (
          <div
            aria-hidden="true"
            className="flex flex-col gap-3 rounded-theme border border-edge bg-panel p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink2">
                Sample booking pipeline preview
              </span>
              <span className="rounded-full bg-panel2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink3">
                Illustrative data
              </span>
            </div>
            <div className="divide-y divide-edge overflow-hidden rounded-lg border border-edge bg-bg">
              {[
                {
                  name: 'Maya Lin',
                  email: 'maya.lin@example.com',
                  event: 'Technical Screen — DSA & Live Code',
                  when: 'Thu · 2:00 – 2:45 PM',
                  chip: 'Interview ready',
                  chipTone: 'accent' as const,
                },
                {
                  name: 'Devon Brooks',
                  email: 'devon@example.com',
                  event: 'System Design Architecture Loop',
                  when: 'Yesterday · 4:00 PM',
                  chip: 'Completed',
                  chipTone: 'good' as const,
                },
                {
                  name: 'Elena Rostova',
                  email: 'elena@example.com',
                  event: 'Candidate Intro & Prep Call',
                  when: 'Fri · 11:00 – 11:30 AM',
                  chip: 'Confirmed',
                  chipTone: 'neutral' as const,
                },
              ].map((sample) => (
                <div
                  key={sample.email}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <CalAvatar name={sample.name} seed={sample.email} className="h-8 w-8" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-ink">{sample.name}</span>
                        <CalChip tone={sample.chipTone}>{sample.chip}</CalChip>
                      </div>
                      <p className="truncate text-[0.6875rem] text-ink3">{sample.event}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[0.6875rem] tabular-nums text-ink3">
                    {sample.when}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const noSearchResults = filteredBookings.length === 0;

  // Filter items by statusFilter when active
  const displayedUpcoming = statusFilter === 'all' || statusFilter === 'upcoming' ? upcoming : [];
  const filteredPast =
    statusFilter === 'completed'
      ? past.filter((b) => b.status === 'completed')
      : statusFilter === 'canceled'
        ? past.filter((b) => b.status === 'canceled')
        : statusFilter === 'upcoming'
          ? []
          : past;
  const displayedPastItems =
    statusFilter === 'all'
      ? pastPageItems
      : filteredPast.slice(
          pastPage * PAST_BOOKINGS_PER_PAGE,
          (pastPage + 1) * PAST_BOOKINGS_PER_PAGE,
        );
  const displayedPastCount =
    statusFilter === 'all'
      ? pastPageCount
      : Math.max(1, Math.ceil(filteredPast.length / PAST_BOOKINGS_PER_PAGE));

  return (
    <div className="flex flex-col gap-4">
      {actionError ? (
        <p
          role="alert"
          className="rounded-theme border border-edge bg-badbg px-3 py-2 text-sm text-bad"
        >
          {actionError}
        </p>
      ) : null}

      {hasOlderBookings ? (
        <p className="text-xs text-ink3">
          Showing your 500 most recent bookings. Older bookings aren’t listed here.
        </p>
      ) : null}

      {/* Filter and Export Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3"
          />
          <TextInput
            id={BOOKINGS_SEARCH_INPUT_ID}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, role, event or company"
            aria-label="Search bookings"
            className={cn('pl-9', query && 'pr-9')}
          />
          {query ? (
            <Button
              variant="quiet"
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2"
              aria-label="Clear search"
              onClick={() => setQuery('')}
            >
              <XIcon className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>

        <Button
          size="sm"
          variant="ghost"
          aria-pressed={linkedOnly}
          onClick={() => setLinkedOnly(!linkedOnly)}
          className="aria-pressed:bg-accent/10 aria-pressed:text-accent"
        >
          Linked boards
        </Button>
        {canWrite && displayedUpcoming.length + filteredPast.length > 0 ? (
          <ExportMenu
            getRows={exportRows}
            fileName={`bookings-export-${dayKey(new Date())}`}
            accessibleLabel="Export bookings"
            className="self-start sm:self-auto"
          />
        ) : null}
      </div>

      {/* Status Filter Chips */}
      <div
        role="tablist"
        aria-label="Booking status filters"
        onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
        className="flex items-center gap-1 overflow-x-auto pb-1"
      >
        <button
          tabIndex={statusFilter === 'all' ? 0 : -1}
          type="button"
          role="tab"
          aria-selected={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
          className={cn(
            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition',
            statusFilter === 'all'
              ? 'bg-accent text-[var(--accent-contrast)]'
              : 'bg-panel2 text-ink3 hover:text-ink',
          )}
        >
          All ({filteredBookings.length})
        </button>
        <button
          tabIndex={statusFilter === 'upcoming' ? 0 : -1}
          type="button"
          role="tab"
          aria-selected={statusFilter === 'upcoming'}
          onClick={() => setStatusFilter('upcoming')}
          className={cn(
            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition',
            statusFilter === 'upcoming'
              ? 'bg-accent text-[var(--accent-contrast)]'
              : 'bg-panel2 text-ink3 hover:text-ink',
          )}
        >
          Upcoming ({upcoming.length})
        </button>
        <button
          tabIndex={statusFilter === 'completed' ? 0 : -1}
          type="button"
          role="tab"
          aria-selected={statusFilter === 'completed'}
          onClick={() => setStatusFilter('completed')}
          className={cn(
            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition',
            statusFilter === 'completed'
              ? 'bg-accent text-[var(--accent-contrast)]'
              : 'bg-panel2 text-ink3 hover:text-ink',
          )}
        >
          Completed ({completedCount})
        </button>
        <button
          tabIndex={statusFilter === 'canceled' ? 0 : -1}
          type="button"
          role="tab"
          aria-selected={statusFilter === 'canceled'}
          onClick={() => setStatusFilter('canceled')}
          className={cn(
            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition',
            statusFilter === 'canceled'
              ? 'bg-accent text-[var(--accent-contrast)]'
              : 'bg-panel2 text-ink3 hover:text-ink',
          )}
        >
          Canceled ({canceledCount})
        </button>
      </div>

      {noSearchResults ? (
        <CalEmpty
          icon={<SearchIcon />}
          title="No bookings match your search"
          body="Try another search or include bookings without an interview."
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery('');
                setLinkedOnly(false);
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          {statusFilter !== 'completed' && statusFilter !== 'canceled' ? (
            <section aria-label="Upcoming bookings">
              <SectionLabel title="Upcoming" count={displayedUpcoming.length} />
              {displayedUpcoming.length > 0 ? (
                <CalList>
                  {displayedUpcoming.map((b) => (
                    <BookingRow
                      key={b.id}
                      booking={b}
                      eventType={etMap.get(b.eventTypeId)}
                      selected={b.id === selectedId}
                      onOpen={openBooking}
                    />
                  ))}
                </CalList>
              ) : (
                <p className="rounded-theme border border-dashed border-edge px-3 py-4 text-center text-xs text-ink3">
                  No upcoming bookings.
                </p>
              )}
            </section>
          ) : null}

          {(statusFilter === 'completed' || statusFilter === 'canceled') && !filteredPast.length ? (
            <p role="status" className="py-4 text-center text-xs text-ink2">
              No {statusFilter} bookings match these filters.
            </p>
          ) : null}
          {statusFilter !== 'upcoming' && filteredPast.length > 0 ? (
            <section aria-label="Past and canceled bookings">
              <SectionLabel
                title={
                  statusFilter === 'completed'
                    ? 'Completed bookings'
                    : statusFilter === 'canceled'
                      ? 'Canceled bookings'
                      : 'Past & canceled'
                }
                count={filteredPast.length}
              />
              <CalList>
                {displayedPastItems.map((b) => (
                  <BookingRow
                    key={b.id}
                    booking={b}
                    eventType={etMap.get(b.eventTypeId)}
                    selected={b.id === selectedId}
                    onOpen={openBooking}
                  />
                ))}
              </CalList>
              {filteredPast.length > PAST_BOOKINGS_PER_PAGE ? (
                <Pager
                  className="mt-2"
                  page={pastPage}
                  pageCount={displayedPastCount}
                  onPageChange={setPastPage}
                  label="Past booking pages"
                  previousLabel="Previous past bookings page"
                  nextLabel="Next past bookings page"
                />
              ) : null}
            </section>
          ) : null}
        </>
      )}

      <BookingDetailSheet
        booking={selected}
        eventType={selected ? etMap.get(selected.eventTypeId) : undefined}
        canWrite={canWrite}
        onClose={() => setSelectedId(null)}
        onCancel={onCancel}
        onPrepInterview={onPrepInterview}
        onOpenInterview={onOpenInterview}
        onAttendance={onAttendance}
        restoreFocusRef={openTriggerRef}
        restoreFocusSelector={`#${BOOKINGS_SEARCH_INPUT_ID}`}
      />
    </div>
  );
}
