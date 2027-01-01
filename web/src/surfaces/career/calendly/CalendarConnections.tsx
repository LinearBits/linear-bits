import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarDaysIcon, CheckCircle2Icon, RefreshCwIcon, TriangleAlertIcon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import {
  connectCalendar,
  disconnectCalendar,
  updateCalendarConnection,
  type CalendarConnection,
  type CalendarOption,
  type CalendarSettingsPatch,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  readAccountQueryData,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import {
  calendarConnectionsQuery,
  calendarOptionsQuery,
} from '@/platform/api/queries/calendlyQueries';
import {
  CONNECTION_PARAM,
  CONNECTION_STATUS_PARAM,
  writeCalendlyHash,
} from '@/lib/navigation/calendlyRoute';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { CalBar, CalCard, CalChip, CalEmpty, CalLoading, Select } from './calendlyUi';

/** Where each provider's consent screen lives. Any other address is refused. */
const OAUTH_HOSTS: Record<string, string> = {
  google: 'accounts.google.com',
};

/** How often to look again while a change is on its way to the calendar. */
const PENDING_REFRESH_MS = 4_000;

interface Notice {
  tone: 'good' | 'bad';
  text: string;
}

function returnNotice(status: string, name: string): Notice {
  switch (status) {
    case 'connected':
      return { tone: 'good', text: `${name} connected.` };
    case 'denied':
      return { tone: 'bad', text: `${name} was not connected because access was declined.` };
    case 'insufficient_scope':
      return {
        tone: 'bad',
        text: `${name} needs every permission on the consent screen. Connect again and keep all boxes ticked.`,
      };
    case 'invalid_session':
      return {
        tone: 'bad',
        text: 'That connection was started from another sign-in. Connect again from this account.',
      };
    case 'invalid_state':
      return { tone: 'bad', text: 'That connection link expired. Connect again.' };
    case 'unavailable':
      return { tone: 'bad', text: `${name} is not set up on this server.` };
    default:
      return { tone: 'bad', text: `${name} could not be connected. Try again.` };
  }
}

function safeOAuthUrl(provider: string, raw: string): string | null {
  try {
    const parsed = new URL(raw);
    const host = OAUTH_HOSTS[provider];
    if (
      !host ||
      parsed.protocol !== 'https:' ||
      parsed.host !== host ||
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

interface ReturnStatus {
  provider: string;
  status: string;
}

// Read and clear are separate on purpose: a state initializer must stay pure
// (StrictMode runs it twice and keeps one result), so clearing happens in an effect.
function readReturnStatus(): ReturnStatus | null {
  if (typeof window === 'undefined') return null;
  const params = new URL(window.location.href).searchParams;
  const status = params.get(CONNECTION_STATUS_PARAM);
  return status ? { provider: params.get(CONNECTION_PARAM) ?? '', status } : null;
}

/** Drops the return status from the URL so a reload does not repeat it. */
function clearReturnStatus(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(CONNECTION_STATUS_PARAM)) return;
  url.searchParams.delete(CONNECTION_STATUS_PARAM);
  url.searchParams.delete(CONNECTION_PARAM);
  writeCalendlyHash({ tab: 'calendars' }, { search: url.search });
}

/** The calendar list names the primary calendar by its address; settings may say 'primary'. */
function isPrimaryRef(id: string, primary: CalendarOption | undefined): boolean {
  return id === 'primary' || (!!primary && id === primary.id);
}

/**
 * The owner's calendar connections: busy times in the calendars they pick hide
 * booking slots, and their meetings and availability are copied to calendars
 * they own. One card per provider the server lists.
 *
 * Keyed on the account: a sign-out or an account switch starts it over, so no
 * notice, confirm or pending write carries into the next account.
 */
export function CalendarConnections({ canWrite }: { canWrite: boolean }) {
  const identity = useAccountIdentity();
  if (!canWrite) return null;
  return <ConnectionList key={identity} identity={identity} />;
}

function ConnectionList({ identity }: { identity: string }) {
  const [returned] = useState(readReturnStatus);
  const copying = readAccountQueryData(calendarConnectionsQuery)?.some(
    (c) => c.connected && c.status === 'active' && c.availabilityPending,
  );
  const connections = useAccountQuery(calendarConnectionsQuery, {
    refetchInterval: copying ? PENDING_REFRESH_MS : false,
  });
  const list = connections.data;

  useEffect(clearReturnStatus, []);

  if (!list && connections.isError) {
    return (
      <CalEmpty
        icon={<TriangleAlertIcon aria-hidden />}
        title="Couldn’t load calendar settings"
        body="Check your connection and try again."
        action={
          <Button variant="ghost" size="sm" onClick={() => void connections.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  if (!list) return <CalLoading />;

  const usable = list.filter((c) => c.available || c.connected);
  // A result for a provider with no card to show it on still needs saying.
  const orphan = returned && !usable.some((c) => c.provider === returned.provider);
  const orphanName = list.find((c) => c.provider === returned?.provider)?.name ?? 'The calendar';
  return (
    <div className="flex flex-col gap-5">
      {orphan ? <NoticeLine notice={returnNotice(returned.status, orphanName)} /> : null}
      {usable.length === 0 ? (
        <CalEmpty
          icon={<CalendarDaysIcon aria-hidden />}
          title="Calendar sync is unavailable"
          body={`${list.map((c) => c.name).join(', ') || 'No calendar'} is not set up on this server.`}
        />
      ) : (
        usable.map((c) => (
          <ConnectionCard
            key={c.provider}
            identity={identity}
            connection={c}
            returnStatus={returned?.provider === c.provider ? returned.status : null}
          />
        ))
      )}
    </div>
  );
}

function NoticeLine({ notice }: { notice: Notice }) {
  return (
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
  );
}

function ConnectionCard({
  identity,
  connection,
  returnStatus,
}: {
  identity: string;
  connection: CalendarConnection;
  returnStatus: string | null;
}) {
  const { provider, name } = connection;
  const mountedRef = useRef(true);
  // A setting being saved shows at once, until the server's answer arrives as a new connection.
  const [pending, setPending] = useState<{
    on: CalendarConnection;
    patch: CalendarSettingsPatch;
  } | null>(null);
  const [busy, setBusy] = useState<'connect' | 'disconnect' | 'save' | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(() =>
    returnStatus ? returnNotice(returnStatus, name) : null,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const conn = pending?.on === connection ? { ...connection, ...pending.patch } : connection;
  const { connected } = conn;
  const needsReconnect = connected && conn.status === 'reauth_required';

  const optionsQuery = useMemo(() => calendarOptionsQuery(provider), [provider]);
  const calendarList = useAccountQuery(connected && !needsReconnect ? optionsQuery : null);
  const calendars = calendarList.data ?? null;
  const primary = calendars?.find((c) => c.primary);
  const writable = calendars?.filter((c) => c.canWrite) ?? [];

  const store = useCallback(
    (update: (current: CalendarConnection) => CalendarConnection) =>
      setAccountQueryData(identity, calendarConnectionsQuery, (current) =>
        (current ?? []).map((c) => (c.provider === provider ? update(c) : c)),
      ),
    [identity, provider],
  );

  const connect = async () => {
    setBusy('connect');
    setNotice(null);
    const returnTo = `${window.location.pathname}${window.location.hash}`;
    const res = await connectCalendar(provider, returnTo);
    // Left, or another account took over (which remounts this card): no redirect.
    if (!mountedRef.current) return;
    const url = res.ok ? safeOAuthUrl(provider, res.data) : null;
    if (url) {
      window.location.assign(url);
      return;
    }
    setBusy(null);
    setNotice(
      !res.ok && res.error ? { tone: 'bad', text: res.error } : returnNotice('failed', name),
    );
  };

  const disconnect = async () => {
    setBusy('disconnect');
    void cancelAccountQuery(identity, calendarConnectionsQuery);
    const ok = await disconnectCalendar(provider);
    if (ok) store((current) => ({ ...current, connected: false, accountEmail: '' }));
    if (!mountedRef.current) return;
    setBusy(null);
    setConfirmDisconnect(false);
    setNotice(
      ok
        ? { tone: 'good', text: `${name} disconnected.` }
        : { tone: 'bad', text: `Could not disconnect ${name}. Try again.` },
    );
  };

  const save = async (patch: CalendarSettingsPatch) => {
    setPending({ on: connection, patch });
    setBusy('save');
    void cancelAccountQuery(identity, calendarConnectionsQuery);
    const res = await updateCalendarConnection(provider, patch);
    if (res.ok) store(() => res.data);
    if (!mountedRef.current) return;
    if (!res.ok) setPending(null);
    setBusy(null);
    setNotice(res.ok ? null : { tone: 'bad', text: res.error || 'Could not save. Try again.' });
  };

  const conflictIds = conn.conflictCalendarIds;
  const isChecked = (option: CalendarOption) =>
    conflictIds.some((id) => id === option.id || (option.primary && id === 'primary'));
  const toggleConflictCalendar = (option: CalendarOption) => {
    const ref = option.primary ? 'primary' : option.id;
    const without = conflictIds.filter(
      (id) => id !== option.id && !(option.primary && isPrimaryRef(id, primary)),
    );
    void save({ conflictCalendarIds: isChecked(option) ? without : [...without, ref] });
  };
  const saving = busy !== null;

  return (
    <section aria-label={name} className="flex flex-col gap-2">
      <CalBar
        title={name}
        meta={
          connected
            ? `Connected as ${conn.accountEmail}`
            : 'Block busy times, and add your meetings and availability to your calendar'
        }
      >
        {connected && !needsReconnect ? (
          <CalChip tone="good" icon={CheckCircle2Icon}>
            Syncing
          </CalChip>
        ) : null}
        {needsReconnect ? (
          <CalChip tone="warn" icon={TriangleAlertIcon}>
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
            <CalendarDaysIcon aria-hidden className="h-3.5 w-3.5" />
            Connect {name}
          </Button>
        ) : confirmDisconnect ? (
          <span className="flex items-center gap-1.5">
            <span className="text-xs text-ink3">Stop syncing? Meetings stay in your calendar.</span>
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

      {notice ? <NoticeLine notice={notice} /> : null}

      {needsReconnect ? (
        <CalCard className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink2">
            {conn.lastError ||
              `${name} stopped accepting this connection. Reconnect to keep syncing.`}
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void connect()}
            loading={busy === 'connect'}
            disabled={!conn.available}
          >
            <RefreshCwIcon aria-hidden className="h-3.5 w-3.5" />
            Reconnect
          </Button>
        </CalCard>
      ) : null}

      {connected && !needsReconnect ? (
        <CalCard flush className="divide-y divide-edge">
          <SyncOption
            label="Check for conflicts"
            hint="Hide booking times when you’re busy in these calendars."
            checked={conn.checkConflicts}
            disabled={saving}
            onToggle={() => void save({ checkConflicts: !conn.checkConflicts })}
          >
            {calendars ? (
              <ul className="ml-6 flex flex-col gap-1" aria-label="Calendars checked for conflicts">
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
                {calendarList.isError ? calendarList.error.message : 'Loading your calendars…'}
              </p>
            )}
          </SyncOption>

          <SyncOption
            label="Add bookings to my calendar"
            hint="New bookings appear in your calendar. Cancels, reschedules and event type edits follow."
            checked={conn.addBookings}
            disabled={saving}
            onToggle={() => void save({ addBookings: !conn.addBookings })}
          >
            <CalendarPicker
              label="Calendar to add bookings to"
              value={conn.writeCalendarId}
              options={writable}
              disabled={saving}
              onPick={(writeCalendarId) => void save({ writeCalendarId })}
            />
          </SyncOption>

          <SyncOption
            label="Show my availability in my calendar"
            hint="Your weekly hours and date overrides appear as free time. Edit them in Availability, not in your calendar."
            checked={conn.syncAvailability}
            disabled={saving}
            onToggle={() => void save({ syncAvailability: !conn.syncAvailability })}
          >
            <CalendarPicker
              label="Calendar to show availability in"
              value={conn.availabilityCalendarId}
              options={writable}
              disabled={saving}
              onPick={(availabilityCalendarId) => void save({ availabilityCalendarId })}
            />
            <AvailabilitySyncState conn={conn} />
          </SyncOption>
        </CalCard>
      ) : null}
    </section>
  );
}

function AvailabilitySyncState({ conn }: { conn: CalendarConnection }) {
  if (conn.lastError) return <p className="ml-6 text-xs text-bad">{conn.lastError}</p>;
  if (conn.availabilityPending) {
    return <p className="ml-6 text-xs text-ink3">Updating your calendar…</p>;
  }
  if (!conn.availabilitySyncedAt) return null;
  return (
    <p className="ml-6 text-xs text-ink3">
      Up to date · last updated {relativeTime(conn.availabilitySyncedAt)}
    </p>
  );
}

function SyncOption({
  label,
  hint,
  checked,
  disabled,
  onToggle,
  children,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5">
      <label className="flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          className="mt-0.5 rounded border-edge"
          checked={checked}
          disabled={disabled}
          onChange={onToggle}
        />
        <span className="flex flex-col">
          <span className="text-sm font-medium text-ink">{label}</span>
          <span className="text-xs text-ink3">{hint}</span>
        </span>
      </label>
      {checked ? children : null}
    </div>
  );
}

function CalendarPicker({
  label,
  value,
  options,
  disabled,
  onPick,
}: {
  label: string;
  value: string;
  options: CalendarOption[];
  disabled: boolean;
  onPick: (calendarId: string) => void;
}) {
  if (options.length === 0) return null;
  const primary = options.find((c) => c.primary);
  return (
    <Select
      id={`calendly-calendar-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      name="calendar-id"
      aria-label={label}
      className="ml-6 max-w-xs"
      value={isPrimaryRef(value, primary) ? (primary?.id ?? 'primary') : value}
      disabled={disabled}
      onChange={(event) =>
        onPick(event.target.value === primary?.id ? 'primary' : event.target.value)
      }
    >
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.summary || option.id}
          {option.primary ? ' (primary)' : ''}
        </option>
      ))}
    </Select>
  );
}
