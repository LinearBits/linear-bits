import { useCallback, useId, useMemo, useRef, useState, useEffect } from 'react';
import { BellRingIcon, Loader2Icon, MailIcon } from 'lucide-react';
import {
  getLearningReminderPreferences,
  putLearningReminderPreferences,
  type LearningReminderCadence,
  type LearningReminderPreferences,
} from '@/platform/api/learningRemindersApi';
import { Btn, FormCard, FormCardContent, FormCardFooter, FormCardHeader } from '@linearbits/sdk/ui';
import { track } from '@/lib/analytics/track';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { DeviceTimeZoneAction } from './DeviceTimeZoneAction';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { IconChip, ToggleRow } from '@/components/shared/profileUi';

type LearningReminderPreferencesSectionProps = {
  readOnly?: boolean;
};

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
  } catch {
    return 'UTC';
  }
}

function defaultPreferences(): LearningReminderPreferences {
  return {
    optedIn: false,
    cadence: 'daily',
    timezone: browserTimeZone(),
    quietHoursStart: '',
    quietHoursEnd: '',
  };
}

function normalizePreferences(
  preferences: LearningReminderPreferences,
): LearningReminderPreferences {
  return {
    optedIn: preferences.optedIn === true,
    cadence: preferences.cadence === 'weekly' ? 'weekly' : 'daily',
    timezone: preferences.timezone?.trim() || browserTimeZone(),
    quietHoursStart: preferences.quietHoursStart?.trim() || '',
    quietHoursEnd: preferences.quietHoursEnd?.trim() || '',
  };
}

function validTimeZone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

function samePreferences(
  left: LearningReminderPreferences,
  right: LearningReminderPreferences,
): boolean {
  return (
    left.optedIn === right.optedIn &&
    left.cadence === right.cadence &&
    left.timezone === right.timezone &&
    left.quietHoursStart === right.quietHoursStart &&
    left.quietHoursEnd === right.quietHoursEnd
  );
}

export function LearningReminderPreferencesSection({
  readOnly = false,
}: LearningReminderPreferencesSectionProps) {
  const { userId, isAnonymous, loading: authLoading, identityEpoch } = useAuth();
  const { config, settled: configSettled } = useSiteConfig();
  const remindersAvailable = configSettled && config.learningReminders?.available === true;
  const accountId = !authLoading && userId && !isAnonymous ? userId : null;
  const audienceKey =
    accountId && remindersAvailable ? JSON.stringify([accountId, identityEpoch]) : null;
  const optedInId = useId();
  const cadenceId = useId();
  const timezoneId = useId();
  const loadRequestId = useRef(0);
  const saveRequestId = useRef(0);
  const savingRef = useRef(false);
  const [preferences, setPreferences] = useState<LearningReminderPreferences>(defaultPreferences);
  const [savedPreferences, setSavedPreferences] = useState<LearningReminderPreferences | null>(
    null,
  );
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const audienceKeyRef = useRef(audienceKey);
  audienceKeyRef.current = audienceKey;

  const load = useCallback(async () => {
    if (!remindersAvailable) {
      setLoading(false);
      setLoadError('');
      setSavedPreferences(null);
      setLoadedFor(null);
      return;
    }
    if (!accountId || !audienceKey) {
      setLoading(false);
      setLoadError('Sign in free to manage reminder preferences.');
      setSavedPreferences(null);
      setLoadedFor(null);
      return;
    }
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setLoadError('');
    const result = await getLearningReminderPreferences();
    if (requestId !== loadRequestId.current) return;
    setLoading(false);
    if (!result.ok || !result.data) {
      setLoadError('Could not load your reminder preferences.');
      setSavedPreferences(null);
      setLoadedFor(audienceKey);
      return;
    }
    const next = normalizePreferences(result.data);
    setPreferences(next);
    setSavedPreferences(next);
    setLoadedFor(audienceKey);
    setSaveError('');
    setSavedMessage('');
  }, [accountId, audienceKey, remindersAvailable]);

  useEffect(() => {
    if (authLoading) return;
    savingRef.current = false;
    setSaving(false);
    void load();
    return () => {
      loadRequestId.current += 1;
      saveRequestId.current += 1;
      savingRef.current = false;
    };
  }, [authLoading, load]);

  const dirty = useMemo(
    () => savedPreferences !== null && !samePreferences(preferences, savedPreferences),
    [preferences, savedPreferences],
  );
  const audienceLoaded = loadedFor === audienceKey;
  const viewLoading =
    authLoading || !configSettled || Boolean(accountId && (!audienceLoaded || loading));
  const viewLoadError =
    !authLoading && !accountId ? 'Sign in free to manage reminder preferences.' : loadError;

  const update = <Key extends 'optedIn' | 'cadence' | 'timezone'>(
    key: Key,
    value: LearningReminderPreferences[Key],
  ) => {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaveError('');
    setSavedMessage('');
  };

  const save = async () => {
    const actionAudience = audienceKey;
    if (!remindersAvailable || !actionAudience || readOnly || savingRef.current || saving || !dirty)
      return;
    const next = normalizePreferences(preferences);
    if (!validTimeZone(next.timezone)) {
      setSaveError('Enter a valid IANA time zone, such as America/Chicago or UTC.');
      setSavedMessage('');
      return;
    }
    const requestId = ++saveRequestId.current;
    savingRef.current = true;
    setSaving(true);
    setSaveError('');
    setSavedMessage('');
    const result = await putLearningReminderPreferences(next);
    if (requestId === saveRequestId.current) savingRef.current = false;
    if (requestId !== saveRequestId.current || audienceKeyRef.current !== actionAudience) return;
    setSaving(false);
    if (!result.ok || !result.data) {
      setSaveError(result.ok ? 'Could not save your reminder preferences.' : result.error);
      return;
    }
    const saved = normalizePreferences(result.data);
    setPreferences(saved);
    setSavedPreferences(saved);
    setSavedMessage('Reminder preferences saved.');
    // Only a switch from off to on is an opt-in; re-saving a cadence is not.
    if (next.optedIn && !savedPreferences?.optedIn)
      track('reminder_opt_in', { surface: 'profile' });
  };

  const showsForm = !viewLoading && remindersAvailable && !viewLoadError;

  return (
    <section
      aria-labelledby="learning-reminders-title"
      aria-busy={viewLoading || saving}
      className="min-w-0"
    >
      <FormCard
        asForm={showsForm}
        className="pf-card"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FormCardHeader
          icon={<IconChip icon={BellRingIcon} />}
          title="Learning reminders"
          titleId="learning-reminders-title"
          description="An unfinished-run nudge, due reviews, weekly progress, and a seven-day inactivity reminder by email."
        />
        <FormCardContent>
          {viewLoading ? (
            <p
              role="status"
              aria-live="polite"
              className="m-0 flex items-center gap-2 text-xs text-ink3"
            >
              <Loader2Icon className="h-4 w-4 animate-spin text-[var(--ph)]" aria-hidden="true" />
              Loading reminder preferences…
            </p>
          ) : !remindersAvailable ? (
            <p role="status" className="m-0 text-xs text-ink3">
              Email reminders are currently unavailable.
            </p>
          ) : viewLoadError ? (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-bad">
              <span>{viewLoadError}</span>
              {accountId ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => void load()}
                  className="font-semibold underline decoration-current/40 underline-offset-2 transition-transform hover:decoration-current active:scale-95 touch-manipulation"
                >
                  Retry
                </button>
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => openAuthDialog({ tab: 'signup', source: 'reminders' })}
                  className="font-semibold underline decoration-current/40 underline-offset-2 transition-transform hover:decoration-current active:scale-95 touch-manipulation"
                >
                  Sign in free
                </button>
              )}
            </div>
          ) : (
            <>
              <div>
                <ToggleRow
                  htmlFor={optedInId}
                  icon={MailIcon}
                  title="Email reminders"
                  hint={preferences.optedIn ? 'Reminders are on.' : 'Reminders are off.'}
                  input={{
                    id: optedInId,
                    'aria-label': 'Email reminders',
                    checked: preferences.optedIn,
                    disabled: saving || readOnly,
                    onChange: (event) => update('optedIn', event.target.checked),
                  }}
                />
              </div>

              <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
                <div className="min-w-0">
                  <label htmlFor={cadenceId} className="pf-label">
                    Cadence
                  </label>
                  <select
                    id={cadenceId}
                    value={preferences.cadence}
                    disabled={saving || readOnly}
                    onChange={(event) =>
                      update('cadence', event.target.value as LearningReminderCadence)
                    }
                    className="pf-select"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label htmlFor={timezoneId} className="pf-label">
                    Time zone
                  </label>
                  <input
                    id={timezoneId}
                    type="text"
                    value={preferences.timezone}
                    maxLength={64}
                    required
                    spellCheck={false}
                    autoCapitalize="none"
                    autoComplete="off"
                    disabled={saving || readOnly}
                    onChange={(event) => update('timezone', event.target.value)}
                    aria-invalid={saveError.includes('time zone') || undefined}
                    aria-describedby={
                      saveError.includes('time zone') ? `${timezoneId}-error` : undefined
                    }
                    placeholder="America/Chicago"
                    className="pf-input"
                  />
                  <DeviceTimeZoneAction
                    value={preferences.timezone}
                    inputId={timezoneId}
                    disabled={saving || readOnly}
                    onSelect={(zone) => update('timezone', zone)}
                  />
                </div>
              </div>

              {readOnly ? (
                <p className="pf-hint !m-0">
                  Reminder preferences cannot be changed while impersonating this account.
                </p>
              ) : null}
              {saveError ? (
                <p role="alert" id={`${timezoneId}-error`} className="m-0 text-xs text-bad">
                  {saveError}
                </p>
              ) : null}
            </>
          )}
        </FormCardContent>
        {showsForm ? (
          <FormCardFooter
            dirty={dirty}
            hint={
              savedMessage ? (
                <span role="status" aria-live="polite" className="text-good">
                  {savedMessage}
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
                  if (savedPreferences) setPreferences(savedPreferences);
                  setSaveError('');
                }}
              >
                Cancel
              </Btn>
            ) : null}
            <Btn
              size="sm"
              variant="primary"
              type="submit"
              loading={saving}
              disabled={!dirty || saving || readOnly}
            >
              {saving ? 'Saving…' : 'Save reminder preferences'}
            </Btn>
          </FormCardFooter>
        ) : null}
      </FormCard>
    </section>
  );
}
