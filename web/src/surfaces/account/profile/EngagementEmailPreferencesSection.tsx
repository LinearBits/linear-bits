import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2Icon, MailIcon, MegaphoneIcon, TrendingUpIcon } from 'lucide-react';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { LIVE_QUERY } from '@/platform/api/query/liveQuery';
import { Btn, FormCard, FormCardContent, FormCardFooter, FormCardHeader } from '@linearbits/sdk/ui';
import { useAuth } from '@/platform/session/authContext';
import { DeviceTimeZoneAction } from './DeviceTimeZoneAction';
import { IconChip, ToggleRow } from '@/components/shared/profileUi';

type EmailPreferences = {
  productUpdates: boolean;
  progressSummary: boolean;
  timezone: string;
  progressAvailable: boolean;
};

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function EngagementEmailPreferencesSection({ readOnly = false }: { readOnly?: boolean }) {
  const runtime = useAppRuntime();
  const auth = useAuth();
  const timezoneId = useId();
  const accountId = !auth.isAnonymous && !auth.loading ? auth.profile?.id : null;
  const [saved, setSaved] = useState<EmailPreferences | null>(null);
  const [draft, setDraft] = useState<EmailPreferences | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const audience = `${accountId ?? ''}:${auth.identityEpoch}`;
  const audienceRef = useRef(audience);
  audienceRef.current = audience;
  const prefsQuery = useQuery(
    {
      queryKey: ['account', 'learning-email-preferences', audience],
      enabled: Boolean(accountId),
      ...LIVE_QUERY,
      queryFn: async ({ signal }) => {
        const result = await platformFetchStatus<EmailPreferences>(
          '/api/learning-email/preferences',
          { signal },
        );
        if (!result.ok) throw new Error(result.error);
        const storedZone = result.data.timezone?.trim() ?? '';
        return {
          loaded: { ...result.data, timezone: storedZone || browserTimeZone() },
          needsZoneSave: !storedZone && !readOnly,
        };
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
  }, [audience, readOnly]);

  useEffect(() => {
    if (!accountId) return;
    if (prefsQuery.isError) {
      setError(
        prefsQuery.error instanceof Error
          ? prefsQuery.error.message
          : 'Could not load preferences.',
      );
      return;
    }
    if (!prefsQuery.data) return;
    const { loaded, needsZoneSave } = prefsQuery.data;
    setError('');
    setSaved(loaded);
    setDraft(loaded);
    // Nothing saved yet: keep this browser's zone, so a weekly summary turned
    // on later is sent on the learner's Monday morning rather than UTC's.
    if (!needsZoneSave) return;
    const requestAudience = audienceRef.current;
    void platformFetchStatus<EmailPreferences>('/api/learning-email/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        productUpdates: loaded.productUpdates,
        progressSummary: loaded.progressSummary,
        timezone: loaded.timezone,
      }),
    }).then((stored) => {
      if (audienceRef.current !== requestAudience || !stored.ok) return;
      setSaved(stored.data);
      // Edits made while this was in flight stay in the draft.
      setDraft((current) =>
        current && JSON.stringify(current) === JSON.stringify(loaded) ? stored.data : current,
      );
    });
  }, [accountId, prefsQuery.data, prefsQuery.dataUpdatedAt, prefsQuery.error, prefsQuery.isError]);

  const edit = (patch: Partial<EmailPreferences>) => {
    setDraft((old) => old && { ...old, ...patch });
    setMessage('');
  };

  const save = async () => {
    if (!draft || !accountId || readOnly || saving) return;
    setSaving(true);
    setMessage('');
    setError('');
    const requestAudience = audienceRef.current;
    const result = await platformFetchStatus<EmailPreferences>('/api/learning-email/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        productUpdates: draft.productUpdates,
        progressSummary: draft.progressSummary,
        timezone: draft.timezone.trim(),
      }),
    });
    // The account changed mid-save: this answer is the previous account's.
    if (audienceRef.current !== requestAudience) return;
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSaved(result.data);
    setDraft(result.data);
    setMessage('Email preferences saved.');
  };

  const dirty = Boolean(draft && saved) && JSON.stringify(saved) !== JSON.stringify(draft);

  return (
    <section aria-labelledby="engagement-email-title" className="min-w-0">
      <FormCard className="pf-card">
        <FormCardHeader
          icon={<IconChip icon={MailIcon} />}
          title="Optional learning emails"
          titleId="engagement-email-title"
          description="Product updates and a weekly summary of your server-recorded learning. Review reminders have their own controls."
        />
        <FormCardContent>
          {!accountId ? (
            <p className="m-0 text-sm text-ink3">Sign in to manage these emails.</p>
          ) : !draft ? (
            !error && (
              <p role="status" className="m-0 flex items-center gap-2 text-sm text-ink3">
                <Loader2Icon className="h-4 w-4 animate-spin text-[var(--ph)]" aria-hidden="true" />
                Loading email preferences…
              </p>
            )
          ) : (
            <>
              <div>
                <ToggleRow
                  icon={MegaphoneIcon}
                  title="Product updates"
                  hint="Announcements about major LinearBits changes."
                  input={{
                    checked: draft.productUpdates,
                    disabled: readOnly || saving,
                    onChange: (event) => edit({ productUpdates: event.target.checked }),
                  }}
                />
              </div>
              <div>
                <ToggleRow
                  icon={TrendingUpIcon}
                  title="Weekly learning progress"
                  hint="Active days, practice, recall, and verified solves. Sent only after a week with activity."
                  input={{
                    checked: draft.progressSummary,
                    disabled: readOnly || saving || !draft.progressAvailable,
                    onChange: (event) => edit({ progressSummary: event.target.checked }),
                  }}
                />
                {!draft.progressAvailable && (
                  <p className="pf-hint !mt-1.5">Progress emails are currently unavailable.</p>
                )}
              </div>
              <div>
                <label className="pf-label" htmlFor={timezoneId}>
                  Time zone
                </label>
                <input
                  id={timezoneId}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="America/Chicago"
                  value={draft.timezone}
                  disabled={readOnly || saving}
                  onChange={(event) => edit({ timezone: event.target.value })}
                  className="pf-input"
                />
                <DeviceTimeZoneAction
                  value={draft.timezone}
                  inputId={timezoneId}
                  disabled={saving || readOnly}
                  onSelect={(zone) => edit({ timezone: zone })}
                />
              </div>
              <p className="pf-hint !m-0">
                Every optional email has an unsubscribe link. Account, security, and billing
                messages are separate.
              </p>
            </>
          )}
          {error && (
            <p role="alert" className="m-0 text-sm text-bad">
              {error}
              {accountId && !draft ? (
                <>
                  {' '}
                  <button
                    tabIndex={0}
                    type="button"
                    className="font-semibold underline"
                    onClick={() => void prefsQuery.refetch()}
                  >
                    Try again
                  </button>
                </>
              ) : null}
            </p>
          )}
        </FormCardContent>
        {accountId && draft ? (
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
                }}
              >
                Cancel
              </Btn>
            ) : null}
            <Btn
              size="sm"
              variant="primary"
              loading={saving}
              disabled={readOnly || saving || !dirty}
              onClick={() => void save()}
            >
              {saving ? 'Saving…' : 'Save email preferences'}
            </Btn>
          </FormCardFooter>
        ) : null}
      </FormCard>
    </section>
  );
}
