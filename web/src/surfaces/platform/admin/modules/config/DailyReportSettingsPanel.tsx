import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3Icon,
  Loader2Icon,
  MailIcon,
  PlusIcon,
  SendIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react';
import { Btn, FormCard, FormCardContent, FormCardFooter } from '@linearbits/sdk/ui';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useIsPlatformOwner } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import { READABLE_DATE_TIME, dateTimeFormat } from '@admin/lib/format';
import {
  fetchDailyPlatformReport,
  sendDailyPlatformReport,
  updateDailyPlatformReport,
  waitForDailyPlatformReportRun,
  type DailyPlatformReportConfig,
  type DailyPlatformReportSettings,
} from './dailyReportApi';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { countLabel } from '@/lib/utils/plural';
import {
  deliveryToast,
  editableSettings,
  EMAIL_PATTERN,
  MAX_RECIPIENTS,
  REPORT_SECTIONS,
  settingsMatch,
  TIME_PATTERN,
  TIMEZONES,
} from './dailyReportHelpers';
import { DailyReportStatusCards } from './DailyReportStatusCards';

// Building a formatter is what validates an IANA name, so validity and the
// stamps share one entry per timezone: its formatter, or null when invalid.
// Keyed by raw input, which is every keystroke in the field, so it is capped and
// kept out of the uncapped shared formatter cache.
const MAX_TIMEZONE_FORMATS = 64;
const TIMEZONE_FORMATS_TOKEN = createRuntimeToken<Map<string, Intl.DateTimeFormat | null>>(
  'admin/dailyReportTimezoneFormats',
);

function timezoneFormat(timezone: string): Intl.DateTimeFormat | null {
  const formats = currentAppRuntime().get(TIMEZONE_FORMATS_TOKEN, () => new Map());
  let format = formats.get(timezone);
  if (format === undefined) {
    try {
      format = new Intl.DateTimeFormat(undefined, { ...READABLE_DATE_TIME, timeZone: timezone });
    } catch {
      format = null;
    }
    if (formats.size >= MAX_TIMEZONE_FORMATS) formats.delete(formats.keys().next().value!);
    formats.set(timezone, format);
  }
  return format;
}

/**
 * The zone's own spelling of a name typed in another case. Intl matches zone
 * names case-insensitively, so "africa/cairo" validates here, while the
 * server's tz database lookup is case-sensitive and refused it.
 */
function canonicalTimezone(timezone: string): string {
  const resolved = timezoneFormat(timezone)?.resolvedOptions().timeZone;
  return resolved && resolved.toLowerCase() === timezone.toLowerCase() ? resolved : timezone;
}

function dateTimeLabel(value: string | null | undefined, timezone: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return (timezoneFormat(timezone) ?? dateTimeFormat(READABLE_DATE_TIME)).format(date);
}

export function DailyReportSettingsPanel() {
  const isOwner = useIsPlatformOwner();
  const { toast } = useToast();
  const requestId = useRef(0);
  const sendRequestId = useRef(0);
  const sendAbort = useRef<AbortController | null>(null);
  const [baseline, setBaseline] = useState<DailyPlatformReportConfig | null>(null);
  const [draft, setDraft] = useState<DailyPlatformReportConfig>({
    enabled: false,
    sendTime: '',
    timezone: '',
    recipients: [],
  });
  const [snapshot, setSnapshot] = useState<DailyPlatformReportSettings | null>(null);
  const [recipientInput, setRecipientInput] = useState('');
  const [recipientError, setRecipientError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [saveConflict, setSaveConflict] = useState(false);
  const [loading, setLoading] = useState(isOwner);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);

  const dirty = baseline !== null && !settingsMatch(baseline, draft);
  const timezoneError = useMemo(() => {
    const timezone = draft.timezone.trim();
    if (!timezone) return 'Timezone is required.';
    return timezoneFormat(timezone) ? '' : 'Enter a valid IANA timezone, such as Africa/Cairo.';
  }, [draft.timezone]);
  const scheduleError = TIME_PATTERN.test(draft.sendTime) ? '' : 'Enter a valid 24-hour time.';
  const recipientsError =
    draft.enabled && draft.recipients.length === 0
      ? 'Add at least one recipient while daily delivery is enabled.'
      : draft.recipients.length > MAX_RECIPIENTS
        ? `A daily report can have at most ${MAX_RECIPIENTS} recipients.`
        : '';
  const recipientLimitReached = draft.recipients.length >= MAX_RECIPIENTS;
  const formValid = !timezoneError && !scheduleError && !recipientsError;
  const canSave =
    dirty &&
    formValid &&
    Boolean(snapshot?.updatedAt) &&
    !saveConflict &&
    !loading &&
    !saving &&
    !sending;

  const applySnapshot = useCallback((settings: DailyPlatformReportSettings) => {
    const next = editableSettings(settings);
    setBaseline(next);
    setDraft(next);
    setSnapshot(settings);
    setRecipientError('');
    setSaveConflict(false);
  }, []);

  const load = useCallback(async () => {
    if (!isOwner) return;
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError('');
    const result = await fetchDailyPlatformReport();
    if (currentRequest !== requestId.current) return;
    if (!result.ok) {
      setLoadError(result.error);
      setLoading(false);
      return;
    }
    applySnapshot(result.data);
    setLoading(false);
  }, [applySnapshot, isOwner]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
      sendRequestId.current += 1;
      sendAbort.current?.abort();
    };
  }, [load]);

  const cancelEdits = () => {
    setRecipientInput('');
    setRecipientError('');
    // After a conflict the values held here are the old ones.
    if (saveConflict) void load();
    else if (baseline) setDraft(baseline);
  };

  const addRecipient = useCallback(() => {
    const recipient = recipientInput.trim().toLowerCase();
    if (draft.recipients.length >= MAX_RECIPIENTS) {
      setRecipientError(`A daily report can have at most ${MAX_RECIPIENTS} recipients.`);
      return;
    }
    if (!EMAIL_PATTERN.test(recipient)) {
      setRecipientError('Enter a valid email address.');
      return;
    }
    if (draft.recipients.includes(recipient)) {
      setRecipientError('This recipient is already on the report.');
      return;
    }
    setDraft((current) => ({ ...current, recipients: [...current.recipients, recipient] }));
    setRecipientInput('');
    setRecipientError('');
  }, [draft.recipients, recipientInput]);

  const setEnabled = useCallback(
    (enabled: boolean) => {
      if (enabled && draft.recipients.length === 0) {
        setRecipientError('Add at least one recipient before enabling daily delivery.');
        return;
      }
      setRecipientError('');
      setDraft((current) => ({ ...current, enabled }));
    },
    [draft.recipients.length],
  );

  const save = useCallback(async () => {
    if (!canSave || !snapshot) return;
    setSaving(true);
    const payload = {
      ...draft,
      timezone: canonicalTimezone(draft.timezone.trim()),
      recipients: draft.recipients.map((recipient) => recipient.trim().toLowerCase()),
      expectedUpdatedAt: snapshot.updatedAt,
    };
    const result = await updateDailyPlatformReport(payload);
    setSaving(false);
    if (!result.ok) {
      if (result.status === 409) {
        setSaveConflict(true);
        toast('Daily report settings changed elsewhere. Reload before saving again.', 'bad');
      } else {
        toast(result.error, 'bad');
      }
      return;
    }
    applySnapshot(result.data);
    toast('Daily platform report settings saved.', 'good');
  }, [applySnapshot, canSave, draft, snapshot, toast]);

  /**
   * Follows an accepted run to a terminal status in the background.
   *
   * Detached from the confirm dialog on purpose: the poll can run for about a
   * minute and a half, and while it was awaited inside `onConfirm` the dialog sat
   * busy and undismissable for all of it. The Send button keeps its spinner
   * instead, and the toast lands when the run settles.
   */
  const trackRun = useCallback(
    async (runId: number, currentSend: number, controller: AbortController) => {
      const polled = await waitForDailyPlatformReportRun(runId, { signal: controller.signal });
      if (currentSend !== sendRequestId.current || controller.signal.aborted) return;
      setSending(false);
      if (!polled.ok) {
        toast(`Report delivery started, but status tracking stopped: ${polled.error}`, 'bad');
        return;
      }
      applySnapshot(polled.data);
      const outcome = deliveryToast(polled.data);
      toast(outcome.message, outcome.variant);
    },
    [applySnapshot, toast],
  );

  const sendNow = useCallback(async () => {
    if (
      dirty ||
      sending ||
      saving ||
      !snapshot?.deliveryConfigured ||
      draft.recipients.length === 0
    ) {
      return;
    }
    const currentSend = ++sendRequestId.current;
    sendAbort.current?.abort();
    const controller = new AbortController();
    sendAbort.current = controller;
    setSending(true);
    const result = await sendDailyPlatformReport();
    if (currentSend !== sendRequestId.current || controller.signal.aborted) return;
    if (!result.ok) {
      const refreshed = await fetchDailyPlatformReport();
      if (currentSend !== sendRequestId.current || controller.signal.aborted) return;
      setSending(false);
      if (refreshed.ok && refreshed.data.lastAttemptAt !== snapshot.lastAttemptAt) {
        applySnapshot(refreshed.data);
        const outcome = deliveryToast(refreshed.data);
        toast(outcome.message, outcome.variant);
        return;
      }
      throw new Error(result.error);
    }
    applySnapshot(result.data);
    if (result.data.lastStatus === 'sending' && result.data.runId) {
      void trackRun(result.data.runId, currentSend, controller);
      return;
    }
    setSending(false);
    const outcome = deliveryToast(result.data);
    toast(outcome.message, outcome.variant);
  }, [applySnapshot, dirty, draft.recipients.length, saving, sending, snapshot, toast, trackRun]);

  const saveScopeRef = useAdminSaveShortcut(() => void save(), canSave);
  useUnsavedChangesWarning(dirty);

  // The delivery card describes what is stored, not the draft: "Schedule saved
  // for 09:00" over an unsaved 09:00 claimed a save that had not happened.
  const statusLabel = useMemo(() => {
    if (!baseline) return '';
    if (!baseline.enabled) return 'Paused';
    const when = `${baseline.sendTime || '—'} (${baseline.timezone || 'timezone required'})`;
    if (snapshot && !snapshot.automaticDeliveryEnabled) return `Schedule saved for ${when}`;
    return `Every day at ${when}`;
  }, [baseline, snapshot]);
  // Stamps are formatted in the STORED timezone. Formatting them in the draft
  // one moved "Next run 08:00" to "Next run 06:00" while the operator was still
  // typing a new zone — a time that names no zone and that nothing will honour.
  const stampZone = snapshot?.timezone ?? '';

  const sendDisabled =
    dirty ||
    sending ||
    saving ||
    !snapshot ||
    !snapshot.deliveryConfigured ||
    draft.recipients.length === 0;
  const sendDisabledReason = dirty
    ? 'Save report settings before sending'
    : snapshot && !snapshot.deliveryConfigured
      ? 'Email delivery is not configured'
      : draft.recipients.length === 0
        ? 'Add at least one recipient before sending'
        : '';

  if (!isOwner) {
    return (
      <div
        role="note"
        aria-label="Platform owner access required"
        className="flex items-start gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] p-3"
      >
        <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-ink">Platform owner only</p>
          <p className="text-[11px] text-ink3">
            Daily reports carry private business metrics, so only the platform owner can view or
            change their schedule and recipients.
          </p>
        </div>
      </div>
    );
  }

  if (loading && !baseline) return <LoadingLine>Loading daily report settings…</LoadingLine>;

  if (loadError && !baseline) return <ErrorRetry message={loadError} onRetry={() => void load()} />;

  return (
    <>
      <div ref={saveScopeRef}>
        <FormCard
          asForm
          aria-label="Daily platform report settings"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormCardContent divided={false} className="space-y-3 p-3">
            <DailyReportStatusCards
              statusLabel={statusLabel}
              storedEnabled={baseline?.enabled ?? false}
              snapshot={snapshot}
              stampZone={stampZone}
              formatStamp={dateTimeLabel}
            />

            <fieldset className="space-y-2" disabled={saving || sending}>
              <legend className="sr-only">Schedule and recipients</legend>
              <label className="flex min-h-8 items-center justify-between gap-3 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5">
                <span>
                  <span className="block text-xs font-semibold text-ink">Send every day</span>
                  <span className="block text-[11px] text-ink3">
                    Pausing keeps the schedule and recipients.
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Send daily platform report"
                  checked={draft.enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
              </label>

              <div className="grid gap-2 sm:grid-cols-2">
                <Field
                  label="Send time"
                  {...(scheduleError ? { error: scheduleError } : {})}
                  required
                >
                  <input
                    className={inputCls}
                    type="time"
                    name="dailyReportSendTime"
                    value={draft.sendTime}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, sendTime: event.target.value }))
                    }
                  />
                </Field>
                <Field
                  label="Timezone"
                  {...(timezoneError ? { error: timezoneError } : {})}
                  required
                >
                  <input
                    className={inputCls}
                    name="dailyReportTimezone"
                    value={draft.timezone}
                    list="daily-report-timezones"
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, timezone: event.target.value }))
                    }
                    placeholder="Africa/Cairo"
                    autoComplete="off"
                  />
                  <datalist id="daily-report-timezones">
                    {TIMEZONES.map((timezone) => (
                      <option key={timezone} value={timezone} />
                    ))}
                  </datalist>
                </Field>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className={consoleChrome.metaLabel}>Recipients</p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink3">
                    <UsersIcon className="h-3 w-3" aria-hidden="true" /> {draft.recipients.length}/
                    {MAX_RECIPIENTS}
                  </span>
                </div>
                <ul className="space-y-1" aria-label="Daily report recipients">
                  {draft.recipients.map((recipient) => (
                    <li
                      key={recipient}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] py-0.5 pl-2.5 pr-0.5"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink2">
                        <MailIcon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <span className="truncate" title={recipient}>
                          {recipient}
                        </span>
                      </span>
                      <button
                        tabIndex={0}
                        type="button"
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-ink3 transition hover:bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] hover:text-bad disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Remove recipient ${recipient}`}
                        title={
                          draft.recipients.length === 1 && draft.enabled
                            ? 'Pause daily delivery before removing the last recipient'
                            : 'Remove'
                        }
                        disabled={draft.recipients.length === 1 && draft.enabled}
                        onClick={() => {
                          setRecipientError('');
                          setDraft((current) => ({
                            ...current,
                            recipients: current.recipients.filter((value) => value !== recipient),
                          }));
                        }}
                      >
                        <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                {recipientsError ? (
                  <p role="alert" className="text-[11px] text-bad">
                    {recipientsError}
                  </p>
                ) : null}
                {recipientLimitReached && !recipientsError ? (
                  <p role="status" className="text-[11px] text-ink3">
                    Recipient limit reached — remove an address before adding another (20 maximum).
                  </p>
                ) : null}
                {draft.recipients.length === 0 && !draft.enabled ? (
                  <p className="text-[11px] text-ink3">
                    No recipients while paused. Add one before enabling or sending.
                  </p>
                ) : null}
                <div className="flex items-start gap-1.5">
                  <Field
                    label="Add recipient"
                    {...(recipientError ? { error: recipientError } : {})}
                    className="flex-1"
                  >
                    <input
                      className={inputCls}
                      type="email"
                      name="dailyReportRecipient"
                      value={recipientInput}
                      onChange={(event) => {
                        setRecipientInput(event.target.value);
                        if (recipientError) setRecipientError('');
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        addRecipient();
                      }}
                      placeholder="teammate@example.com"
                      autoComplete="email"
                      disabled={recipientLimitReached}
                    />
                  </Field>
                  <button
                    tabIndex={recipientLimitReached ? -1 : 0}
                    type="button"
                    className={cn(btnCls, 'mt-5 shrink-0')}
                    disabled={recipientLimitReached}
                    title={
                      recipientLimitReached ? 'A daily report can have at most 20 recipients' : ''
                    }
                    onClick={addRecipient}
                  >
                    <PlusIcon className="h-3 w-3" aria-hidden="true" /> Add
                  </button>
                </div>
              </div>
            </fieldset>

            <p className="flex items-start gap-1.5 text-[11px] text-ink3">
              <BarChart3Icon
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>Covers {REPORT_SECTIONS.join('; ').toLowerCase()}.</span>
            </p>

            {saveConflict ? (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] p-3 text-xs text-warn"
              >
                <p>
                  These settings changed elsewhere. Your draft is kept; reload the latest settings
                  before saving again.
                </p>
                <Btn size="sm" variant="ghost" loading={loading} onClick={() => void load()}>
                  Discard draft and reload
                </Btn>
              </div>
            ) : null}
            {loadError && baseline ? (
              <p role="alert" className="text-xs text-bad">
                {loadError}
              </p>
            ) : null}
          </FormCardContent>
          <FormCardFooter dirty={dirty}>
            <button
              tabIndex={sendDisabled ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={sendDisabled}
              title={sendDisabledReason}
              onClick={() => setSendConfirmOpen(true)}
            >
              {sending ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <SendIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Send now
            </button>
            {dirty && baseline ? (
              <Btn size="sm" variant="quiet" disabled={saving} onClick={cancelEdits}>
                Cancel
              </Btn>
            ) : null}
            <Btn size="sm" variant="primary" type="submit" loading={saving} disabled={!canSave}>
              Save report settings
            </Btn>
          </FormCardFooter>
        </FormCard>
      </div>

      <ConfirmDialog
        open={sendConfirmOpen}
        onClose={() => setSendConfirmOpen(false)}
        title="Send daily platform report now?"
        description={`This sends the current platform report to ${countLabel(draft.recipients.length, 'recipient')} immediately, outside the daily schedule.`}
        confirmLabel={`Send to ${countLabel(draft.recipients.length, 'recipient')}`}
        onConfirm={sendNow}
      />
    </>
  );
}
