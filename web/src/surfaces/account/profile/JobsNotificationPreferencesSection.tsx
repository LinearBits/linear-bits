import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRightLeftIcon,
  BellRingIcon,
  BriefcaseBusinessIcon,
  CalendarCheckIcon,
  ClockIcon,
  Globe2Icon,
  MessageSquareReplyIcon,
  MoonStarIcon,
  SparklesIcon,
  type LucideIcon,
} from 'lucide-react';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { LIVE_QUERY } from '@/platform/api/query/liveQuery';
import { Skeleton } from '@linearbits/design/components';
import { Btn, FormCard, FormCardContent, FormCardFooter, FormCardHeader } from '@linearbits/sdk/ui';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useAuth } from '@/platform/session/authContext';
import { DeviceTimeZoneAction } from './DeviceTimeZoneAction';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { IconChip, ToggleRow } from '@/components/shared/profileUi';

type Cadence = 'immediate' | 'daily' | 'weekly' | 'off';

/** One row of `/api/jobs/notifications/preferences`; fields this page does not edit round-trip. */
interface JobsNotificationPreference {
  event: string;
  channel: string;
  cadence: Cadence;
  enabled: boolean;
  timezone: string;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  [key: string]: unknown;
}

const PATH = '/api/jobs/notifications/preferences';
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const EVENT_LABELS: Record<string, string> = {
  '*': 'All job-search activity',
  reply: 'Employer replies',
  interview: 'Interview requests',
  stage_change: 'Application stage changes',
  job_match: 'New matching roles',
  in_progress_reminder: 'Incomplete applications',
  ai_apply_needs_you: 'AI Apply needs your attention',
};
const EVENT_ICONS: Record<string, LucideIcon> = {
  '*': BellRingIcon,
  reply: MessageSquareReplyIcon,
  interview: CalendarCheckIcon,
  stage_change: ArrowRightLeftIcon,
  job_match: SparklesIcon,
  in_progress_reminder: ClockIcon,
  ai_apply_needs_you: SparklesIcon,
};
const CHANNEL_LABELS: Record<string, string> = {
  in_app: 'In app',
  email: 'Email',
  web_push: 'Browser push',
};
// Browser push needs a provider key this deployment may not have; offer it only then.
const WEB_PUSH_AVAILABLE = Boolean(import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim());

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
  } catch {
    return 'UTC';
  }
}

function validTimeZone(value: string): boolean {
  if (!value.trim()) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
}

interface Draft {
  rows: JobsNotificationPreference[];
  timezone: string;
  quiet: boolean;
  quietStart: string;
  quietEnd: string;
}

function draftFrom(rows: JobsNotificationPreference[]): Draft {
  const first = rows[0];
  return {
    rows,
    timezone: first?.timezone?.trim() || browserTimeZone(),
    quiet: Boolean(first?.quietHoursStart || first?.quietHoursEnd),
    quietStart: first?.quietHoursStart || '22:00',
    quietEnd: first?.quietHoursEnd || '07:00',
  };
}

function rowsForSave(draft: Draft): JobsNotificationPreference[] {
  return draft.rows.map(({ quietHoursStart: _start, quietHoursEnd: _end, ...row }) => ({
    ...row,
    timezone: draft.timezone.trim(),
    // Quiet hours that are off are omitted, never sent as null.
    ...(draft.quiet ? { quietHoursStart: draft.quietStart, quietHoursEnd: draft.quietEnd } : {}),
  }));
}

/**
 * The Jobs group of Profile › Notifications: which job-search events reach the
 * candidate, on which channel, and how often. Employer (Hiring) notifications
 * are per organization and stay in Hiring › Settings.
 */
export function JobsNotificationPreferencesSection({
  readOnly = false,
  compact = false,
  onDirtyChange,
}: {
  readOnly?: boolean;
  /** Jobs settings: a flat section header and small save button to match its neighbours. */
  compact?: boolean;
  /** Reports unsaved edits to an enclosing settings workspace draft guard. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const ids = useId();
  const runtime = useAppRuntime();
  const auth = useAuth();
  const accountId = !auth.isAnonymous && !auth.loading ? (auth.profile?.id ?? null) : null;
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const audience = `${accountId ?? ''}:${auth.identityEpoch}`;
  const audienceRef = useRef(audience);
  audienceRef.current = audience;
  const prefsQuery = useQuery(
    {
      queryKey: ['account', 'jobs-notification-preferences', audience],
      enabled: Boolean(accountId),
      ...LIVE_QUERY,
      queryFn: async ({ signal }) => {
        const result = await platformFetchStatus<{ preferences?: JobsNotificationPreference[] }>(
          PATH,
          { signal },
        );
        if (!result.ok) {
          throw new Error(humanizeRequestError(result, 'Could not load job-search notifications.'));
        }
        return draftFrom(result.data.preferences ?? []);
      },
    },
    runtime.queryClient,
  );

  useEffect(() => {
    setSaved(null);
    setDraft(null);
    setError('');
    setMessage('');
    setSaving(false);
  }, [audience]);

  useEffect(() => {
    if (!accountId) return;
    if (prefsQuery.isError) {
      setError(
        prefsQuery.error instanceof Error
          ? prefsQuery.error.message
          : 'Could not load job-search notifications.',
      );
      return;
    }
    if (!prefsQuery.data) return;
    setError('');
    setSaved(prefsQuery.data);
    setDraft(prefsQuery.data);
  }, [accountId, prefsQuery.data, prefsQuery.dataUpdatedAt, prefsQuery.error, prefsQuery.isError]);

  const dirty = useMemo(
    () => Boolean(draft && saved && JSON.stringify(draft) !== JSON.stringify(saved)),
    [draft, saved],
  );
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  const timezoneValid = draft ? validTimeZone(draft.timezone) : true;
  const quietValid =
    !draft?.quiet || (TIME_PATTERN.test(draft.quietStart) && TIME_PATTERN.test(draft.quietEnd));

  const edit = (patch: Partial<Draft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setMessage('');
  };

  const setCadence = (index: number, cadence: Cadence) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            rows: current.rows.map((row, at) =>
              at === index ? { ...row, cadence, enabled: cadence !== 'off' } : row,
            ),
          }
        : current,
    );
    setMessage('');
  };

  const save = async () => {
    if (!draft || readOnly || saving || !timezoneValid || !quietValid) return;
    setSaving(true);
    setError('');
    setMessage('');
    const requestAudience = audienceRef.current;
    const result = await platformFetchStatus<{ preferences?: JobsNotificationPreference[] }>(PATH, {
      method: 'PUT',
      body: JSON.stringify({ preferences: rowsForSave(draft) }),
    });
    if (audienceRef.current !== requestAudience) return;
    setSaving(false);
    if (!result.ok) {
      setError(humanizeRequestError(result, 'Could not save job-search notifications.'));
      return;
    }
    const next = draftFrom(result.data.preferences ?? []);
    setSaved(next);
    setDraft(next);
    setMessage('Job-search notifications saved.');
  };

  const errorRow = error ? (
    <p role="alert" className={cn('m-0 text-bad', chromeText.sm)}>
      {error}{' '}
      {!draft ? (
        <button
          tabIndex={0}
          type="button"
          className="font-semibold underline"
          onClick={() => void prefsQuery.refetch()}
        >
          Try again
        </button>
      ) : null}
    </p>
  ) : null;

  return (
    <section aria-labelledby={`${ids}-title`} className="min-w-0">
      <FormCard className={compact ? undefined : 'pf-card'}>
        <FormCardHeader
          titleId={`${ids}-title`}
          title={compact ? 'Notifications' : 'Job search'}
          icon={
            compact ? (
              <BellRingIcon aria-hidden className="size-3.5 shrink-0 text-ink3" />
            ) : (
              <IconChip icon={BriefcaseBusinessIcon} />
            )
          }
          description="Replies, interview requests, stage changes and new matching roles."
        />

        {!accountId || !draft || draft.rows.length === 0 ? (
          <FormCardContent>
            {!accountId ? (
              <p className={cn('m-0 text-ink3', chromeText.sm)}>
                Sign in to manage these notifications.
              </p>
            ) : draft ? (
              <>
                <p className={cn('m-0 text-ink3', chromeText.sm)}>
                  No job-search notifications are set up for this account yet.
                </p>
                {errorRow}
              </>
            ) : (
              (errorRow ?? (
                <div>
                  <Skeleton
                    ariaLabel="Loading job-search notifications"
                    className="h-28 rounded-[var(--pf-radius-ctl)]"
                  />
                </div>
              ))
            )}
          </FormCardContent>
        ) : (
          <>
            <FormCardContent>
              {/* A plain list: one hairline row per notification, the cadence on the right. */}
              <ul className="@container/notices divide-y divide-[var(--pf-hairline,var(--border))]">
                {draft.rows.map((row, index) => {
                  const event = EVENT_LABELS[row.event] ?? row.event;
                  const channel = CHANNEL_LABELS[row.channel] ?? row.channel;
                  const pushOff = row.channel === 'web_push' && !WEB_PUSH_AVAILABLE;
                  const on = row.enabled && row.cadence !== 'off';
                  return (
                    <li
                      key={`${row.event}:${row.channel}`}
                      data-on={on || undefined}
                      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 py-2 @xs/notices:grid-cols-[auto_minmax(0,1fr)_auto]"
                    >
                      {(() => {
                        const Icon = EVENT_ICONS[row.event] ?? BellRingIcon;
                        return (
                          <Icon
                            className={cn(
                              'size-4 shrink-0',
                              on ? 'text-[var(--ph-ink)]' : 'text-ink3',
                            )}
                            aria-hidden
                          />
                        );
                      })()}
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block font-medium text-ink [overflow-wrap:anywhere]',
                            chromeText.sm,
                          )}
                        >
                          {event}
                        </span>
                        <span
                          className={cn('block text-ink3 [overflow-wrap:anywhere]', chromeText.xs)}
                        >
                          {channel}
                          {pushOff ? ' · not available on this site' : ''}
                        </span>
                      </span>
                      <select
                        aria-label={`${event}, ${channel}`}
                        className="pf-select col-start-2 !h-9 !w-auto min-w-0 @xs/notices:col-start-3 pointer-coarse:!h-11"
                        value={row.enabled ? row.cadence : 'off'}
                        disabled={readOnly || saving || pushOff}
                        onChange={(changeEvent) =>
                          setCadence(index, changeEvent.target.value as Cadence)
                        }
                      >
                        <option value="immediate">Right away</option>
                        <option value="daily">Daily digest</option>
                        <option value="weekly">Weekly digest</option>
                        <option value="off">Off</option>
                      </select>
                    </li>
                  );
                })}
              </ul>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-4">
                <div className="min-w-0">
                  <label className="block">
                    <span className="pf-subhead mb-2 flex items-center gap-1.5">
                      <Globe2Icon className="size-3.5 text-[var(--ph-ink)]" aria-hidden />
                      Time zone
                    </span>
                    <input
                      className="pf-input"
                      id={`${ids}-timezone`}
                      value={draft.timezone}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      disabled={readOnly || saving}
                      aria-invalid={!timezoneValid}
                      aria-describedby={timezoneValid ? undefined : `${ids}-timezone-error`}
                      onChange={(event) => edit({ timezone: event.target.value })}
                    />
                  </label>
                  {!timezoneValid ? (
                    <span
                      id={`${ids}-timezone-error`}
                      className={cn('mt-1.5 block text-bad', chromeText.xs)}
                    >
                      Use a time zone like America/Chicago.
                    </span>
                  ) : null}
                  <DeviceTimeZoneAction
                    value={draft.timezone}
                    inputId={`${ids}-timezone`}
                    disabled={saving || readOnly}
                    onSelect={(zone) => edit({ timezone: zone })}
                  />
                </div>
                <fieldset className="min-w-0">
                  <legend className="pf-subhead mb-2 flex items-center gap-1.5">
                    <MoonStarIcon className="size-3.5 text-[var(--ph-ink)]" aria-hidden />
                    Quiet hours
                  </legend>
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
                    <ToggleRow
                      className="!py-2"
                      title="Hold notifications overnight"
                      input={{
                        checked: draft.quiet,
                        disabled: readOnly || saving,
                        onChange: (event) => edit({ quiet: event.target.checked }),
                      }}
                    />
                    {draft.quiet ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <input
                          type="time"
                          aria-label="Quiet hours start"
                          className="pf-input !h-9 min-w-0 flex-[1_1_6rem] pointer-coarse:!h-11"
                          value={draft.quietStart}
                          aria-invalid={!TIME_PATTERN.test(draft.quietStart)}
                          aria-describedby={!quietValid ? `${ids}-quiet-error` : undefined}
                          disabled={readOnly || saving}
                          onChange={(event) => edit({ quietStart: event.target.value })}
                        />
                        <span className={cn('text-ink3', chromeText.xs)}>to</span>
                        <input
                          type="time"
                          aria-label="Quiet hours end"
                          className="pf-input !h-9 min-w-0 flex-[1_1_6rem] pointer-coarse:!h-11"
                          value={draft.quietEnd}
                          aria-invalid={!TIME_PATTERN.test(draft.quietEnd)}
                          aria-describedby={!quietValid ? `${ids}-quiet-error` : undefined}
                          disabled={readOnly || saving}
                          onChange={(event) => edit({ quietEnd: event.target.value })}
                        />
                      </span>
                    ) : null}
                    {!quietValid ? (
                      <p id={`${ids}-quiet-error`} role="alert" className="text-xs text-bad">
                        Enter both a start and an end time.
                      </p>
                    ) : null}
                  </div>
                </fieldset>
              </div>

              {errorRow}
            </FormCardContent>
            <FormCardFooter
              dirty={dirty}
              hint={
                message ? (
                  <span role="status" className="text-good">
                    {message}
                  </span>
                ) : undefined
              }
            >
              {dirty ? (
                <Btn
                  size="sm"
                  variant="quiet"
                  disabled={saving}
                  onClick={() => {
                    setDraft(saved);
                    setError('');
                    setMessage('');
                  }}
                >
                  Cancel
                </Btn>
              ) : null}
              <Btn
                size="sm"
                variant="primary"
                loading={saving}
                disabled={readOnly || !dirty || !timezoneValid || !quietValid}
                onClick={() => void save()}
              >
                {compact ? 'Save' : 'Save job-search notifications'}
              </Btn>
            </FormCardFooter>
          </>
        )}
      </FormCard>
    </section>
  );
}
