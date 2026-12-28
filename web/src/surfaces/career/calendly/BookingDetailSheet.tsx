import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  BriefcaseIcon,
  CalendarCheckIcon,
  CalendarPlusIcon,
  CheckIcon,
  CheckCircle2Icon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  MailIcon,
  MapPinIcon,
  MessagesSquareIcon,
  PhoneIcon,
  UserXIcon,
  VideoIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { Button } from '@linearbits/shared/ui/formControls';
import { bookingIcsUrl, type CalendlyBooking, type CalendlyEventType } from '@/platform';
import {
  BOOKING_STATUS_META,
  CalAvatar,
  CalChip,
  CalSheet,
  InterviewBadge,
  browserTimezone,
  durationLabel,
  formatDayInZone,
  formatTimeRangeInZone,
  googleCalendarUrl,
  isValidIanaTimezone,
  outlookCalendarUrl,
  CALENDLY_COPY_FEEDBACK_MS,
  zoneAbbrev,
  type AttendanceOutcome,
  bookingHasEnded,
} from './calendlyUi';

const VIRTUAL_LOCATION_RE = /^https?:\/\//i;

type CopyField = 'email' | 'phone';
type ActionKind = 'cancel' | 'prep' | AttendanceOutcome;
interface PendingAction {
  kind: ActionKind;
}

function CopyableContact({
  icon: Icon,
  href,
  value,
  field,
  copiedField,
  copyLabel,
  copiedLabel,
  onCopy,
}: {
  icon: LucideIcon;
  href: string;
  value: string;
  field: CopyField;
  copiedField: CopyField | null;
  copyLabel: string;
  copiedLabel: string;
  onCopy: (field: CopyField, value: string) => Promise<boolean>;
}) {
  const copied = copiedField === field;
  return (
    <div className="flex items-center gap-2 text-sm text-ink2">
      <Icon className="h-3.5 w-3.5 shrink-0 text-ink3" />
      <a href={href} className="min-w-0 truncate hover:text-ink">
        {value}
      </a>
      <Button
        variant="quiet"
        size="icon"
        className="ml-auto shrink-0"
        aria-label={copied ? copiedLabel : copyLabel}
        onClick={() => void onCopy(field, value)}
      >
        {copied ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
}

/**
 * Full-detail slide-over for a single booking — the destination every
 * `BookingRow` click opens. Owns its own transient UI state (confirm/copy/busy
 * flags) but every mutation still runs through the handlers `useBookingsList`
 * gives `BookingsList`, so optimistic state stays in one place.
 */
export function BookingDetailSheet({
  booking,
  eventType,
  canWrite,
  onClose,
  onCancel,
  onPrepInterview,
  onOpenInterview,
  onAttendance,
  restoreFocusRef,
  restoreFocusSelector,
}: {
  booking: CalendlyBooking | null;
  eventType: CalendlyEventType | undefined;
  canWrite: boolean;
  onClose: () => void;
  onCancel: (b: CalendlyBooking) => Promise<void>;
  onPrepInterview: (b: CalendlyBooking) => Promise<void>;
  /** Open a prepared booking's interview (its prep launches the booking's board). */
  onOpenInterview: (b: CalendlyBooking) => void;
  onAttendance: (b: CalendlyBooking, outcome: AttendanceOutcome) => Promise<void>;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  restoreFocusSelector?: string;
}) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [pendingActions, setPendingActions] = useState<Map<string, PendingAction>>(() => new Map());
  const pendingBookingIdsRef = useRef(new Set<string>());
  const {
    copiedKey: copiedField,
    copy: runCopy,
    reset: resetCopyFeedback,
  } = useKeyedCopyFeedback<CopyField>(CALENDLY_COPY_FEEDBACK_MS);

  // Retargeting the sheet at a different booking (or closing it) must not
  // carry over another booking's in-flight confirm/copied state. In-flight
  // *mutations* deliberately survive this — see runAction.
  useEffect(() => {
    setConfirmingCancel(false);
    resetCopyFeedback();
  }, [booking?.id, resetCopyFeedback]);

  // The ref blocks same-render repeats; state keeps every in-flight booking visibly busy.
  const runAction = async (kind: ActionKind, target: CalendlyBooking, run: () => Promise<void>) => {
    if (pendingBookingIdsRef.current.has(target.id)) return;
    pendingBookingIdsRef.current.add(target.id);
    const action: PendingAction = { kind };
    setPendingActions((current) => new Map(current).set(target.id, action));
    try {
      await run();
    } finally {
      pendingBookingIdsRef.current.delete(target.id);
      setPendingActions((current) => {
        if (current.get(target.id) !== action) return current;
        const next = new Map(current);
        next.delete(target.id);
        return next;
      });
    }
  };

  const runCancel = () => {
    if (!booking) return;
    setConfirmingCancel(false);
    void runAction('cancel', booking, () => onCancel(booking));
  };

  const runPrepInterview = () => {
    if (!booking) return;
    void runAction('prep', booking, () => onPrepInterview(booking));
  };

  const runAttendance = (outcome: AttendanceOutcome) => {
    if (!booking) return;
    void runAction(outcome, booking, () => onAttendance(booking, outcome));
  };

  const tz = booking ? browserTimezone() : '';
  const badge = booking ? BOOKING_STATUS_META[booking.status] : undefined;
  const isConfirmed = booking?.status === 'confirmed';
  const isPast = booking ? bookingHasEnded(booking) : false;
  const inviteeTz = booking?.inviteeTimezone ?? '';
  const ownerTimeRange = booking ? formatTimeRangeInZone(booking.startsAt, booking.endsAt, tz) : '';
  const inviteeTimeRange =
    booking && inviteeTz && isValidIanaTimezone(inviteeTz)
      ? formatTimeRangeInZone(booking.startsAt, booking.endsAt, inviteeTz)
      : '';
  // Compare rendered output, not raw zone-name strings: a legacy alias like
  // "US/Eastern" differs from the canonical "America/New_York" as text but
  // renders an identical time, and showing "sees" for the exact same time
  // would misleadingly imply the invitee is elsewhere.
  const showInviteeTz = Boolean(inviteeTimeRange) && inviteeTimeRange !== ownerTimeRange;
  const pendingAction = booking ? pendingActions.get(booking.id) : undefined;
  const isBusy = Boolean(pendingAction);
  const isLoading = (kind: ActionKind) => pendingAction?.kind === kind;
  // The copy buttons' aria-label swap ("Copy email" → "Email copied") isn't
  // reliably re-announced by every screen reader (VoiceOver in particular) —
  // this live region is the backstop that always is.
  const copyAnnouncement =
    copiedField === 'email' ? 'Email copied' : copiedField === 'phone' ? 'Phone number copied' : '';
  const location = eventType?.location ?? '';
  const isVirtualLocation = VIRTUAL_LOCATION_RE.test(location);
  const company = eventType?.jobCompany ?? '';
  const linkedInterview = Boolean(booking?.interviewSessionId);
  // Shared by both calendar-link builders below so Google and Outlook can
  // never see different title/time/location values if one call site is
  // edited later and the other isn't.
  const calendarEvent = booking
    ? {
        title: `${eventType?.title ?? 'Meeting'} — ${booking.inviteeName || 'Guest'}`,
        startUtc: booking.startsAt,
        endUtc: booking.endsAt,
        ...(location ? { location } : {}),
      }
    : null;

  const footer = booking && canWrite && (
    <>
      {isConfirmed && isPast ? (
        <>
          <Button
            variant="ghost"
            size="sm"
            loading={isLoading('completed')}
            disabled={isBusy}
            onClick={() => runAttendance('completed')}
          >
            <CheckCircle2Icon className="h-3.5 w-3.5" /> Completed
          </Button>
          <Button
            variant="quiet"
            size="sm"
            loading={isLoading('no_show')}
            disabled={isBusy}
            onClick={() => runAttendance('no_show')}
          >
            <UserXIcon className="h-3.5 w-3.5" /> No-show
          </Button>
        </>
      ) : isConfirmed ? (
        <>
          {!linkedInterview ? (
            <Button
              variant="ghost"
              size="sm"
              loading={isLoading('prep')}
              disabled={isBusy}
              onClick={() => runPrepInterview()}
            >
              <MessagesSquareIcon className="h-3.5 w-3.5" /> Prep interview
            </Button>
          ) : null}
          {confirmingCancel ? (
            <>
              <span className="mr-auto text-[0.6875rem] font-medium text-bad">
                The invitee will be notified.
              </span>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => setConfirmingCancel(false)}
                disabled={isBusy}
              >
                Keep
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={isLoading('cancel')}
                disabled={isBusy}
                onClick={() => runCancel()}
                aria-label={`Confirm cancel ${booking.inviteeName || 'Guest'}`}
              >
                <XIcon className="h-3.5 w-3.5" /> Cancel booking
              </Button>
            </>
          ) : (
            <Button
              variant="danger"
              size="sm"
              disabled={isBusy}
              onClick={() => setConfirmingCancel(true)}
            >
              <XIcon className="h-3.5 w-3.5" /> Cancel booking
            </Button>
          )}
        </>
      ) : null}
    </>
  );

  return (
    <CalSheet
      open={Boolean(booking)}
      onClose={onClose}
      icon={CalendarCheckIcon}
      title={booking?.inviteeName || 'Guest'}
      {...(eventType?.title ? { description: eventType.title } : {})}
      {...(restoreFocusRef ? { restoreFocusRef } : {})}
      {...(restoreFocusSelector ? { restoreFocusSelector } : {})}
      footer={footer}
    >
      {booking ? (
        <div className="flex flex-col gap-4">
          <span className="sr-only" role="status" aria-live="polite">
            {copyAnnouncement}
          </span>
          <div className="flex items-center gap-3">
            <CalAvatar
              name={booking.inviteeName || 'Guest'}
              seed={booking.inviteeEmail || booking.id}
              className="h-9 w-9"
            />
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {badge ? (
                <CalChip tone={badge.tone}>{badge.label}</CalChip>
              ) : isConfirmed ? (
                <CalChip tone="accent">Confirmed</CalChip>
              ) : null}
              {linkedInterview ? <InterviewBadge label="Interview ready" /> : null}
              {company || booking.jobId ? (
                <CalChip icon={BriefcaseIcon}>{company || 'Linked job'}</CalChip>
              ) : null}
            </div>
          </div>

          {linkedInterview ? (
            <div className="flex items-center justify-between gap-3 rounded-theme border border-edge bg-accentbg/20 p-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-[var(--accent-contrast)]">
                  <MessagesSquareIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-ink">Interview Studio Provisioned</p>
                  <p className="text-[0.6875rem] text-ink3">
                    Collaborative coding canvas &amp; rubric are ready.
                  </p>
                </div>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenInterview(booking);
                }}
                className="shrink-0 text-xs font-semibold"
              >
                Open Studio &rarr;
              </Button>
            </div>
          ) : null}

          {isConfirmed && !isPast ? (
            <div className="rounded-theme border border-edge bg-panel p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
                <CheckCircle2Icon className="h-3.5 w-3.5 studio-accent-ink" /> Candidate Prep
                Checklist
              </p>
              <div className="space-y-1.5 text-xs text-ink2">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" className="rounded border-edge" />
                  <span>Review candidate background &amp; target level</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" className="rounded border-edge" />
                  <span>Select 1–2 target challenges from Question Bank</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" className="rounded border-edge" />
                  <span>Calibrate scoring rubric &amp; evaluation notes</span>
                </label>
              </div>
            </div>
          ) : null}

          <div className="rounded-theme border border-edge bg-panel2 px-3 py-2.5">
            <p className="text-sm font-semibold text-ink">
              {formatDayInZone(booking.startsAt, tz)}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-ink2">
              <ClockIcon className="h-3.5 w-3.5 shrink-0 text-ink3" />
              {ownerTimeRange} <span aria-hidden>·</span> {zoneAbbrev(booking.startsAt, tz)}
              {eventType ? (
                <span className="text-ink3">
                  <span aria-hidden>·</span> {durationLabel(eventType.durationMinutes)}
                </span>
              ) : null}
            </p>
            {showInviteeTz ? (
              <p className="mt-1 text-[0.6875rem] text-muted-foreground">
                {booking.inviteeName || 'Invitee'} sees {inviteeTimeRange}{' '}
                <span aria-hidden>·</span> {zoneAbbrev(booking.startsAt, inviteeTz)}
              </p>
            ) : null}
          </div>

          {location ? (
            <div className="flex items-start gap-2 text-sm text-ink2">
              {isVirtualLocation ? (
                <VideoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink3" />
              ) : (
                <MapPinIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink3" />
              )}
              {isVirtualLocation ? (
                <a
                  href={location}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 truncate text-accent underline-offset-2 hover:underline"
                >
                  Join meeting
                </a>
              ) : (
                <span className="min-w-0 break-words">{location}</span>
              )}
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            {booking.inviteeEmail ? (
              <CopyableContact
                icon={MailIcon}
                href={`mailto:${booking.inviteeEmail}`}
                value={booking.inviteeEmail}
                field="email"
                copiedField={copiedField}
                copyLabel="Copy email"
                copiedLabel="Email copied"
                onCopy={runCopy}
              />
            ) : null}
            {booking.inviteePhone ? (
              <CopyableContact
                icon={PhoneIcon}
                href={`tel:${booking.inviteePhone}`}
                value={booking.inviteePhone}
                field="phone"
                copiedField={copiedField}
                copyLabel="Copy phone number"
                copiedLabel="Phone number copied"
                onCopy={runCopy}
              />
            ) : null}
          </div>

          {booking.inviteeNotes ? (
            <blockquote className="rounded-theme border-l-2 border-edge bg-panel2 px-3 py-2 text-sm text-ink2">
              “{booking.inviteeNotes}”
            </blockquote>
          ) : null}

          {booking.status !== 'canceled' ? (
            <div>
              <p className="mb-1.5 text-xs font-medium text-ink2">Add to calendar</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="sm" asChild>
                  <a href={googleCalendarUrl(calendarEvent!)} target="_blank" rel="noreferrer">
                    <CalendarPlusIcon className="h-3.5 w-3.5" /> Google
                  </a>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <a href={outlookCalendarUrl(calendarEvent!)} target="_blank" rel="noreferrer">
                    <CalendarPlusIcon className="h-3.5 w-3.5" /> Outlook
                  </a>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <a href={bookingIcsUrl(booking.manageToken)}>
                    <DownloadIcon className="h-3.5 w-3.5" /> .ics
                  </a>
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </CalSheet>
  );
}
