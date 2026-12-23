import { useEffect, useMemo, useState } from 'react';
import { MailOpenIcon } from 'lucide-react';
import { z } from 'zod';
import {
  accountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { useZodForm } from '@/lib/forms/useZodForm';
import { isPlatformOwner } from '@linearbits/shared/permissions';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useAuth } from '@admin/shell/adminAuth';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';

type Settings = {
  weeklyEnabled: boolean;
  monthlyEnabled: boolean;
  updatedAt: string;
  recipients: string[];
  sendTime: string;
  timezone: string;
  mailAvailable: boolean;
  lastStatus: string;
  lastSentAt?: string;
};

const digestScheduleSchema = z.object({
  weeklyEnabled: z.boolean(),
  monthlyEnabled: z.boolean(),
});

export function FeedbackDigestSettings({ reload = 0 }: { reload?: number }) {
  const identity = useAccountIdentity();
  const { profile } = useAuth();
  const owner = isPlatformOwner(profile);
  const [saveError, setSaveError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const form = useZodForm(digestScheduleSchema, {
    defaultValues: { weeklyEnabled: false, monthlyEnabled: false },
  });
  const { reset: resetForm } = form;
  const saving = form.formState.isSubmitting;

  const digestQuery = useMemo(
    () =>
      accountQuery(
        ['admin', 'analytics', 'feedback-digest', reload, attempt],
        async (signal) => {
          const result = await platformFetchStatus<Settings>(
            '/api/admin/engagement/feedback-digest',
            { signal },
          );
          if (!result.ok) throw new Error(result.error);
          return result.data;
        },
        { staleTime: 0 },
      ),
    [reload, attempt],
  );
  const query = useAccountQuery(owner ? digestQuery : null);
  const settings = query.data ?? null;
  const error = saveError || (query.error ? query.error.message : '');

  useEffect(() => {
    if (!query.data) return;
    resetForm({
      weeklyEnabled: query.data.weeklyEnabled,
      monthlyEnabled: query.data.monthlyEnabled,
    });
  }, [query.data, resetForm]);

  if (!owner) return null;

  const save = form.handleSubmit(async (values) => {
    if (!settings) return;
    const result = await platformFetchStatus<Settings>('/api/admin/engagement/feedback-digest', {
      method: 'PUT',
      body: JSON.stringify({
        weeklyEnabled: values.weeklyEnabled,
        monthlyEnabled: values.monthlyEnabled,
        expectedUpdatedAt: settings.updatedAt,
      }),
    });
    if (result.ok) {
      setAccountQueryData(identity, digestQuery, result.data);
      resetForm({
        weeklyEnabled: result.data.weeklyEnabled,
        monthlyEnabled: result.data.monthlyEnabled,
      });
      setSaveError('');
    } else if (result.status === 409) {
      // Saved elsewhere since this page loaded: every retry against the old
      // `updatedAt` would conflict again, so re-read and show what is stored now.
      const fresh = await platformFetchStatus<Settings>('/api/admin/engagement/feedback-digest');
      if (fresh.ok) {
        setAccountQueryData(identity, digestQuery, fresh.data);
        resetForm({
          weeklyEnabled: fresh.data.weeklyEnabled,
          monthlyEnabled: fresh.data.monthlyEnabled,
        });
        setSaveError(
          'The digest schedule was changed elsewhere. It has been reloaded — review it and save again.',
        );
      } else setSaveError(result.error);
    } else setSaveError(result.error);
  });

  return (
    <section className="space-y-2 rounded-xl border border-edge bg-panel p-4">
      <div className="flex flex-wrap items-center gap-1">
        <MailOpenIcon className="h-4 w-4 text-accent" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-ink">Feedback email digests</h2>
        <InfoButton
          label="About feedback email digests"
          icon={MailOpenIcon}
          info={{
            title: 'Feedback email digests',
            summary:
              'Weekly and monthly summaries of feedback counts, tags and references — never message text. Owner only; both start off.',
            points: [
              'Tick Weekly, Monthly or both, then save.',
              'Recipients, send time and time zone come from System → Daily platform report.',
            ],
            note: 'Each recipient and closed period has one durable delivery key, so a digest is never sent twice. Automatic delivery needs APP_URL or PUBLIC_APP_URL for the links.',
          }}
        />
      </div>
      {error && settings && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {settings ? (
        <>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
            <dt className="text-ink3">Recipients</dt>
            <dd className="break-words text-ink">{settings.recipients.join(', ') || 'none'}</dd>
            <dt className="text-ink3">Sends at</dt>
            <dd className="text-ink">
              {settings.sendTime} {settings.timezone}
            </dd>
            <dt className="text-ink3">Scheduled delivery</dt>
            <dd className={settings.mailAvailable ? 'text-good' : 'text-warn'}>
              {settings.mailAvailable ? 'available' : 'unavailable'}
            </dd>
            <dt className="text-ink3">Last delivery</dt>
            <dd className="text-ink">
              {settings.lastStatus}
              {settings.lastSentAt ? (
                <span className="text-ink3">
                  {' '}
                  · {formatDateTime(settings.lastSentAt, READABLE_DATE_TIME)}
                </span>
              ) : null}
            </dd>
          </dl>
          <form
            className="flex flex-wrap items-center gap-4 text-xs text-ink"
            onSubmit={(e) => void save(e)}
          >
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('weeklyEnabled')} />
              Weekly
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('monthlyEnabled')} />
              Monthly
            </label>
            <button
              type="submit"
              tabIndex={0}
              className={btnCls}
              disabled={saving || !form.formState.isDirty}
            >
              {saving ? 'Saving…' : 'Save digest schedule'}
            </button>
          </form>
        </>
      ) : error ? (
        <ErrorRetry
          message={error}
          onRetry={() => {
            setSaveError('');
            setAttempt((n) => n + 1);
          }}
        />
      ) : (
        <LoadingLine>Loading digest settings…</LoadingLine>
      )}
    </section>
  );
}
