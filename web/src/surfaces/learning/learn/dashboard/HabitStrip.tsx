import { useCallback, useEffect, useState } from 'react';
import { BellRingIcon, FlameIcon, PlayIcon } from 'lucide-react';
import { track } from '@/lib/analytics/track';
import {
  refreshLearningStreak,
  useLearningStreak,
} from '@/platform/api/queries/learningStreakQueries';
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
  const [prefs, setPrefs] = useState<{ key: string; value: LearningReminderPreferences } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  // The account whose preferences read failed: the toggle cannot know what to
  // flip (and must not overwrite saved choices), so it offers a retry instead.
  const [readFailed, setReadFailed] = useState<string | null>(null);
  const [readAttempt, setReadAttempt] = useState(0);
  // The account whose last reminders save failed; cleared by the next try.
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  const [freezing, setFreezing] = useState(false);
  const [freezeFailed, setFreezeFailed] = useState<string | null>(null);

  const handleUseFreeze = useCallback(async () => {
    if (!accountKey || freezing) return;
    setFreezing(true);
    setFreezeFailed(null);
    const res = await import('@/platform/api/learningMistakeApi')
      .then(({ activateStreakFreeze }) => activateStreakFreeze())
      .catch(() => null);
    if (res?.ok) await refreshLearningStreak().catch(() => undefined);
    else setFreezeFailed(accountKey);
    setFreezing(false);
  }, [accountKey, freezing]);
  const freezeSummary = summary?.freezes ?? null;

  useEffect(() => {
    if (!accountKey || !remindersAvailable) return;
    let cancelled = false;
    void getLearningReminderPreferences().then((res) => {
      if (cancelled) return;
      if (!res.ok || !res.data) {
        setReadFailed(accountKey);
        return;
      }
      setReadFailed(null);
      setPrefs({ key: accountKey, value: res.data });
    });
    return () => {
      cancelled = true;
    };
  }, [accountKey, remindersAvailable, readAttempt]);

  const current = prefs && prefs.key === accountKey ? prefs.value : null;
  const readUnavailable = current === null && !!accountKey && readFailed === accountKey;
  const toggleReminders = useCallback(async () => {
    if (!accountKey || saving) return;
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
    setSaving(false);
    if (!res?.ok) {
      setSaveFailed(accountKey);
      return;
    }
    setPrefs({ key: accountKey, value: res.data ?? next });
    if (next.optedIn) track('reminder_opt_in', { surface: 'learning_dashboard' });
  }, [accountKey, current, saving]);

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
            className="learn-card__habit-toggle"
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
              className="learn-card__habit-toggle"
              onClick={() => {
                setReadFailed(null);
                setReadAttempt((attempt) => attempt + 1);
              }}
            >
              <BellRingIcon aria-hidden />
              Reminders unavailable — retry
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className="learn-card__habit-toggle"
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
