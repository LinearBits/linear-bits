import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/shared/formControls';
import {
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  updateGoogleCalendar,
  type GoogleCalendarOption,
  type GoogleCalendarSettingsPatch,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import {
  googleCalendarListQuery,
  googleCalendarQuery,
} from '@/platform/api/queries/calendlyQueries';
import { GOOGLE_CALENDAR_STATUS_PARAM, writeCalendlyHash } from '@/lib/navigation/calendlyRoute';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { CalBar, CalCard, CalChip, CalEmpty, CalLoading, Select } from './calendlyUi';

const RETURN_MESSAGES: Record<string, { tone: 'good' | 'bad'; text: string }> = {
  connected: { tone: 'good', text: 'Google Calendar connected.' },
  denied: { tone: 'bad', text: 'Google Calendar was not connected — access was declined.' },
  insufficient_scope: {
    tone: 'bad',
    text: 'Google Calendar needs every permission on the consent screen. Connect again and keep all boxes ticked.',
  },
  invalid_session: {
    tone: 'bad',
    text: 'That connection was started from another sign-in. Connect again from this account.',
  },
  invalid_state: { tone: 'bad', text: 'That connection link expired. Connect again.' },
  unavailable: { tone: 'bad', text: 'Google Calendar is not set up on this server.' },
};

const GENERIC_FAILURE = 'Google Calendar could not be connected. Try again.';

function safeGoogleCalendarOAuthUrl(raw: string | undefined): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== 'accounts.google.com' ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

// Read and clear are separate on purpose: a state initializer must stay pure
// (StrictMode runs it twice and keeps one result), so clearing happens in an effect.
function readReturnStatus(): string | null {
  if (typeof window === 'undefined') return null;
  return new URL(window.location.href).searchParams.get(GOOGLE_CALENDAR_STATUS_PARAM);
}

/** Drops the return status from the URL so a reload does not repeat it. */
function clearReturnStatus(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(GOOGLE_CALENDAR_STATUS_PARAM)) return;
  url.searchParams.delete(GOOGLE_CALENDAR_STATUS_PARAM);
  writeCalendlyHash({ tab: 'calendars' }, { search: url.search });
}

/** The calendar list names the primary calendar by its address; settings may say 'primary'. */
function isPrimaryRef(id: string, primary: GoogleCalendarOption | undefined): boolean {
  return id === 'primary' || (!!primary && id === primary.id);
}

/**
 * Google Calendar for Scheduling: busy times in the owner's chosen calendars
 * hide booking slots, and each new booking is added to one calendar they own.
 *
 * Keyed on the account: a sign-out or an account switch starts the card over,
 * so no notice, confirm or pending write carries into the next account.
 */
export function GoogleCalendarCard({ canWrite }: { canWrite: boolean }) {
  const identity = useAccountIdentity();
  return <GoogleCalendarSettings key={identity} identity={identity} canWrite={canWrite} />;
}

function GoogleCalendarSettings({ identity, canWrite }: { identity: string; canWrite: boolean }) {
  const mountedRef = useRef(true);
  const connection = useAccountQuery(canWrite ? googleCalendarQuery : null);
  // A setting being saved shows at once; the server's answer then replaces it.
  const [pendingPatch, setPendingPatch] = useState<GoogleCalendarSettingsPatch | null>(null);
  const [busy, setBusy] = useState<'connect' | 'disconnect' | 'save' | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(() => {
    const status = readReturnStatus();
    if (!status) return null;
    return RETURN_MESSAGES[status] ?? { tone: 'bad', text: GENERIC_FAILURE };
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (canWrite) clearReturnStatus();
  }, [canWrite]);

  const loaded = canWrite ? connection.data : undefined;
  const conn = useMemo(
    () => (loaded && pendingPatch ? { ...loaded, ...pendingPatch } : loaded),
    [loaded, pendingPatch],
  );
  const connected = !!conn?.connected;
  const needsReconnect = connected && conn?.status === 'reauth_required';

  const calendarList = useAccountQuery(
    connected && !needsReconnect ? googleCalendarListQuery : null,
  );
  const calendars = calendarList.data ?? null;
  const calendarsError = calendarList.isError ? calendarList.error.message : null;

  const primary = useMemo(() => calendars?.find((c) => c.primary), [calendars]);
  const writable = useMemo(() => (calendars ?? []).filter((c) => c.canWrite), [calendars]);

  const connect = useCallback(async () => {
    setBusy('connect');
    setNotice(null);
    const returnTo = `${window.location.pathname}${window.location.hash}`;
    const res = await connectGoogleCalendar(returnTo);
    // Left, or another account took over (which remounts this card): no redirect.
    if (!mountedRef.current) return;
    if (res.ok) {
      const safeUrl = safeGoogleCalendarOAuthUrl(res.data);
      if (safeUrl) {
        window.location.assign(safeUrl);
        return;
      }
      setBusy(null);
      setNotice({ tone: 'bad', text: GENERIC_FAILURE });
      return;
    }
    setBusy(null);
    setNotice({ tone: 'bad', text: res.error || GENERIC_FAILURE });
  }, []);

  const disconnect = useCallback(async () => {
    setBusy('disconnect');
    void cancelAccountQuery(identity, googleCalendarQuery);
    const ok = await disconnectGoogleCalendar();
    if (ok && loaded) {
      setAccountQueryData(identity, googleCalendarQuery, (current) => ({
        ...(current ?? loaded),
        connected: false,
        accountEmail: '',
      }));
    }
    if (!mountedRef.current) return;
    setBusy(null);
    setConfirmDisconnect(false);
    setNotice(
      ok
        ? { tone: 'good', text: 'Google Calendar disconnected.' }
        : { tone: 'bad', text: 'Could not disconnect Google Calendar. Try again.' },
    );
  }, [identity, loaded]);

  const save = useCallback(
    async (patch: GoogleCalendarSettingsPatch) => {
      if (!conn) return;
      setPendingPatch(patch);
      setBusy('save');
      void cancelAccountQuery(identity, googleCalendarQuery);
      const res = await updateGoogleCalendar(patch);
      if (res.ok) setAccountQueryData(identity, googleCalendarQuery, res.data);
      if (!mountedRef.current) return;
      setPendingPatch(null);
      setBusy(null);
      setNotice(res.ok ? null : { tone: 'bad', text: res.error || 'Could not save. Try again.' });
    },
    [conn, identity],
  );

  if (!canWrite) return null;
  const noticeMessage = notice ? (
    <p
      role="status"
      className={
        notice.tone === 'good'
          ? 'rounded-theme border border-edge bg-goodbg px-3 py-2 text-xs text-good'
          : 'rounded-theme border border-edge bg-badbg px-3 py-2 text-xs text-bad'
      }
    >
      {notice.text}
    </p>
  ) : null;

  if (!conn && connection.isError) {
    return (
      <>
        {noticeMessage}
        <CalEmpty
          icon={<TriangleAlert aria-hidden />}
          title="Couldn’t load calendar settings"
          body="Check your connection and try again."
          action={
            <Button variant="ghost" size="sm" onClick={() => void connection.refetch()}>
              Try again
            </Button>
          }
        />
      </>
    );
  }
  if (!conn) return noticeMessage ?? <CalLoading />;
  if (!conn.available && !conn.connected) {
    return (
      <>
        {noticeMessage}
        <CalEmpty
          icon={<CalendarDays aria-hidden />}
          title="Google Calendar is unavailable"
          body="This workspace does not have Google Calendar set up."
        />
      </>
    );
  }

  const conflictIds = conn.conflictCalendarIds;
  const isChecked = (option: GoogleCalendarOption) =>
    conflictIds.some((id) => id === option.id || (option.primary && id === 'primary'));
  const toggleConflictCalendar = (option: GoogleCalendarOption) => {
    const ref = option.primary ? 'primary' : option.id;
    const without = conflictIds.filter(
      (id) => id !== option.id && !(option.primary && isPrimaryRef(id, primary)),
    );
    void save({ conflictCalendarIds: isChecked(option) ? without : [...without, ref] });
  };
  const writeValue = isPrimaryRef(conn.writeCalendarId, primary)
    ? (primary?.id ?? 'primary')
    : conn.writeCalendarId;
  const saving = busy !== null;

  return (
    <section aria-label="Google Calendar" className="flex flex-col gap-2">
      <CalBar
        title="Google Calendar"
        meta={
          connected
            ? `Connected as ${conn.accountEmail}`
            : 'Block busy times and add new bookings to your calendar'
        }
      >
        {connected && !needsReconnect ? (
          <CalChip tone="good" icon={CheckCircle2}>
            Syncing
          </CalChip>
        ) : null}
        {needsReconnect ? (
          <CalChip tone="warn" icon={TriangleAlert}>
            Reconnect needed
          </CalChip>
        ) : null}
        {!connected ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => void connect()}
            loading={busy === 'connect'}
            disabled={!conn.available || saving}
          >
            <CalendarDays aria-hidden className="h-3.5 w-3.5" />
            Connect Google Calendar
          </Button>
        ) : confirmDisconnect ? (
          <span className="flex items-center gap-1.5">
            <span className="text-xs text-ink3">Stop syncing?</span>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void disconnect()}
              loading={busy === 'disconnect'}
            >
              Disconnect
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setConfirmDisconnect(false)}>
              Cancel
            </Button>
          </span>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDisconnect(true)}
            disabled={saving}
          >
            Disconnect
          </Button>
        )}
      </CalBar>

      {noticeMessage}

      {needsReconnect ? (
        <CalCard className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink2">
            {conn.lastError ||
              'Google stopped accepting this connection. Reconnect to keep busy times and bookings in sync.'}
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void connect()}
            loading={busy === 'connect'}
            disabled={!conn.available}
          >
            <RefreshCw aria-hidden className="h-3.5 w-3.5" />
            Reconnect
          </Button>
        </CalCard>
      ) : null}

      {connected && !needsReconnect ? (
        <CalCard flush className="divide-y divide-edge">
          <div className="flex flex-col gap-2 px-3 py-2.5">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 rounded border-edge"
                checked={conn.checkConflicts}
                disabled={saving}
                onChange={() => void save({ checkConflicts: !conn.checkConflicts })}
              />
              <span className="flex flex-col">
                <span className="text-sm font-medium text-ink">Check for conflicts</span>
                <span className="text-xs text-ink3">
                  Hide booking times when you’re busy in these calendars.
                </span>
              </span>
            </label>
            {conn.checkConflicts ? (
              calendars ? (
                <ul
                  className="ml-6 flex flex-col gap-1"
                  aria-label="Calendars checked for conflicts"
                >
                  {calendars.map((option) => (
                    <li key={option.id}>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-ink2">
                        <input
                          type="checkbox"
                          className="rounded border-edge"
                          checked={isChecked(option)}
                          disabled={saving}
                          onChange={() => toggleConflictCalendar(option)}
                        />
                        <span
                          aria-hidden
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ background: option.color || 'var(--accent)' }}
                        />
                        <span className="min-w-0 truncate">
                          {option.summary || option.id}
                          {option.primary ? <span className="text-ink3"> · primary</span> : null}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ml-6 text-xs text-ink3">
                  {calendarsError ?? 'Loading your calendars…'}
                </p>
              )
            ) : null}
          </div>

          <div className="flex flex-col gap-2 px-3 py-2.5">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 rounded border-edge"
                checked={conn.addBookings}
                disabled={saving}
                onChange={() => void save({ addBookings: !conn.addBookings })}
              />
              <span className="flex flex-col">
                <span className="text-sm font-medium text-ink">Add bookings to my calendar</span>
                <span className="text-xs text-ink3">
                  New bookings appear in Google Calendar; cancels and reschedules follow.
                </span>
              </span>
            </label>
            {conn.addBookings && writable.length > 0 ? (
              <Select
                aria-label="Calendar to add bookings to"
                className="ml-6 max-w-xs"
                value={writeValue}
                disabled={saving}
                onChange={(event) => {
                  const chosen = writable.find((c) => c.id === event.target.value);
                  void save({ writeCalendarId: chosen?.primary ? 'primary' : event.target.value });
                }}
              >
                {writable.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.summary || option.id}
                    {option.primary ? ' (primary)' : ''}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>
        </CalCard>
      ) : null}
    </section>
  );
}
