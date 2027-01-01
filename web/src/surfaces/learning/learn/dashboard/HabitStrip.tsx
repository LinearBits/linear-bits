import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRingIcon, FlameIcon, PlayIcon } from 'lucide-react';
import { track } from '@/lib/analytics/track';
import {
  refreshLearningStreak,
  useLearningStreak,
} from '@/platform/api/queries/learningStreakQueries';
import {
  accountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  getLearningReminderPreferences,
  putLearningReminderPreferences,
  type LearningReminderPreferences,
} from '@/platform/api/learningRemindersApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { runQuotaLabel, useRunQuota } from '@/surfaces/learning/learn/premium/useRunQuota';

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * The habit loop a Free account keeps: the server-owned streak (freezes
 * applied, `GET /api/learning/streak`), today's run allowance, and a one-tap learning reminder. All three are
 * account state derived from telemetry, not a personal layer served back, so
 * Free and Pro see the same strip. Pro's strip simply never counts runs.
 */
export function HabitStrip() {
  const auth = useAuthOptional();
  const { config, settled } = useSiteConfig();
  const signedIn = Boolean(
    auth && !auth.loading && auth.configured && auth.profile?.id && !auth.isAnonymous,
  );
  const accountKey = signedIn ? JSON.stringify([auth?.profile?.id, auth?.identityEpoch]) : null;
  const summary = useLearningStreak(signedIn);
  const quota = useRunQuota();
  const remindersAvailable = settled && config.learningReminders?.available === true;
  const [saving, setSaving] = useState(false);
  // The account whose last reminders save failed; cleared by the next try.
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  const [freezing, setFreezing] = useState(false);
  const [freezeFailed, setFreezeFailed] = useState<string | null>(null);
  const accountKeyRef = useRef(accountKey);
  accountKeyRef.current = accountKey;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    setSaving(false);
    setFreezing(false);
  }, [accountKey]);

  const handleUseFreeze = useCallback(async () => {
    if (!accountKey || freezing) return;
    const capturedAccountKey = accountKey;
    const capturedIdentity = currentAccountSession().identity;
    const isSameAccount = () =>
      mountedRef.current &&
      accountKeyRef.current === capturedAccountKey &&
      currentAccountSession().identity === capturedIdentity;
    setFreezing(true);
    setFreezeFailed(null);
    const res = await import('@/platform/api/learningMistakeApi')
      .then(({ activateStreakFreeze }) => activateStreakFreeze())
      .catch(() => null);
    if (!isSameAccount()) return;
    if (res?.ok) await refreshLearningStreak().catch(() => undefined);
    else setFreezeFailed(capturedAccountKey);
    if (isSameAccount()) setFreezing(false);
  }, [accountKey, freezing]);
  const freezeSummary = summary?.freezes ?? null;

  const reminderPrefsQuery = useMemo(
    () =>
      accountKey && remindersAvailable
        ? accountQuery<LearningReminderPreferences>(
            ['learning', 'reminder-prefs', accountKey],
            async () => {
              const res = await getLearningReminderPreferences();
              if (!res.ok || !res.data) {
                throw new Error('Could not load learning reminder preferences.');
              }
              return res.data;
            },
            { staleTime: 0 },
          )
        : null,
    [accountKey, remindersAvailable],
  );
  const reminderPrefsResult = useAccountQuery(reminderPrefsQuery);
  const current = reminderPrefsQuery ? (reminderPrefsResult.data ?? null) : null;
  const readUnavailable =
    current === null && Boolean(reminderPrefsQuery) && reminderPrefsResult.isError;
  const toggleReminders = useCallback(async () => {
    if (!accountKey || !reminderPrefsQuery || saving) return;
    const capturedAccountKey = accountKey;
    const capturedIdentity = currentAccountSession().identity;
    const isSameAccount = () =>
      mountedRef.current &&
      accountKeyRef.current === capturedAccountKey &&
      currentAccountSession().identity === capturedIdentity;
    const next: LearningReminderPreferences = {
      optedIn: !(current?.optedIn ?? false),
      cadence: current?.cadence ?? 'daily',
      timezone: current?.timezone || browserTimeZone(),
      quietHoursStart: current?.quietHoursStart ?? '',
      quietHoursEnd: current?.quietHoursEnd ?? '',
    };
    setSaving(true);
    setSaveFailed(null);
    const res = await putLearningReminderPreferences(next).catch(() => null);
    if (!isSameAccount()) return;
    setSaving(false);
    if (!res?.ok) {
      setSaveFailed(capturedAccountKey);
      return;
    }
    setAccountQueryData(capturedIdentity, reminderPrefsQuery, res.data ?? next);
    if (next.optedIn) track('reminder_opt_in', { surface: 'learning_dashboard' });
  }, [accountKey, current, reminderPrefsQuery, saving]);

  if (!signedIn) return null;
  const streak = summary?.streak ?? 0;
  const runs = runQuotaLabel(quota);

  return (
    <ul className="learn-card__habit" aria-label="Your habit">
      <li data-testid="habit-streak">
        <FlameIcon aria-hidden />
        {streak > 0
          ? `${streak}-day streak${freezeSummary && freezeSummary.dates.length > 0 ? ' (freeze-protected)' : ''}`
          : summary
            ? 'Start a streak today'
            : summary === null
              ? 'Streak unavailable'
              : 'Streak loading'}
      </li>
      {freezeSummary ? (
        <li data-testid="habit-freeze">
          <button
            tabIndex={0}
            type="button"
            className="learn-card__habit-toggle min-h-11 sm:min-h-0 pointer-coarse:min-h-11"
            disabled={freezing || freezeSummary.tokensAvailable <= 0}
            onClick={() => void handleUseFreeze()}
            title="Protect yesterday or today with a monthly streak freeze token"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="2" x2="22" y1="12" y2="12" />
              <line x1="12" x2="12" y1="2" y2="22" />
              <path d="m20 16-4-4 4-4" />
              <path d="m4 8 4 4-4 4" />
              <path d="m16 4-4 4-4-4" />
              <path d="m8 20 4-4 4 4" />
            </svg>
            {freezing
              ? 'Applying freeze…'
              : freezeSummary.tokensAvailable > 0
                ? `Freeze streak (${freezeSummary.tokensAvailable} left)`
                : '0 freezes left this month'}
          </button>
          {freezeFailed === accountKey ? (
            <span role="status">Couldn’t apply the freeze</span>
          ) : null}
        </li>
      ) : null}
      {runs ? (
        <li data-testid="habit-runs">
          <PlayIcon aria-hidden />
          {runs}
        </li>
      ) : null}
      {remindersAvailable ? (
        <li>
          {readUnavailable ? (
            <button
              tabIndex={0}
              type="button"
              className="learn-card__habit-toggle min-h-11 sm:min-h-0 pointer-coarse:min-h-11"
              onClick={() => {
                void reminderPrefsResult.refetch();
              }}
            >
              <BellRingIcon aria-hidden />
              Reminders unavailable — retry
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className="learn-card__habit-toggle min-h-11 sm:min-h-0 pointer-coarse:min-h-11"
              aria-pressed={current?.optedIn === true}
              disabled={saving || current === null}
              onClick={() => void toggleReminders()}
            >
              <BellRingIcon aria-hidden />
              {current?.optedIn ? 'Reminders on' : 'Remind me'}
            </button>
          )}
          {saveFailed === accountKey && !readUnavailable ? (
            <span role="status">Couldn’t save — try again</span>
          ) : null}
        </li>
      ) : null}
    </ul>
  );
}
