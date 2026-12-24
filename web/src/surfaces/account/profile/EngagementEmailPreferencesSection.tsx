import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2Icon, MailIcon, MegaphoneIcon, TrendingUpIcon } from 'lucide-react';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { LIVE_QUERY } from '@/platform/api/query/liveQuery';
import { cn } from '@/lib/utils/cn';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAuth } from '@/platform/session/authContext';
import { DeviceTimeZoneAction } from './DeviceTimeZoneAction';
import { CardHeader, DirtyMark, ToggleRow } from '@/components/shared/profileUi';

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
    <section aria-labelledby="engagement-email-title" className="pf-card">
      <CardHeader
        icon={MailIcon}
        title="Optional learning emails"
        titleId="engagement-email-title"
        description="Product updates and a weekly summary of your server-recorded learning. Review reminders have their own controls."
      />
      {!accountId ? (
        <p className="mt-4 text-sm text-ink3">Sign in to manage these emails.</p>
      ) : !draft ? (
        !error && (
          <p role="status" className="mt-4 flex items-center gap-2 text-sm text-ink3">
            <Loader2Icon className="h-4 w-4 animate-spin text-[var(--ph)]" aria-hidden="true" />
            Loading email preferences…
          </p>
        )
      ) : (
        <>
          <div className="pf-card__body space-y-2.5">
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
            <div className="max-w-80 border-t border-edge pt-3">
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
          </div>
          <div className="pf-card__foot">
            <span className="min-w-0">
              <DirtyMark
                show={dirty}
                disabled={saving}
                onCancel={() => {
                  setDraft(saved);
                  setError('');
                }}
              />
            </span>
            <button
              tabIndex={readOnly || saving || !dirty ? -1 : 0}
              type="button"
              onClick={() => void save()}
              disabled={readOnly || saving || !dirty}
              className={cn(
                'inline-flex min-h-9 items-center justify-center gap-2 rounded-[var(--pf-radius-ctl)] bg-accent px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50',
                focusRing,
              )}
            >
              {saving ? <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {saving ? 'Saving…' : 'Save email preferences'}
            </button>
          </div>
          <p className="pf-hint !mt-3">
            Every optional email has an unsubscribe link. Account, security, and billing messages
            are separate.
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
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
      {message && (
        <p role="status" className="mt-3 text-sm text-good">
          {message}
        </p>
      )}
    </section>
  );
}
