import { dayKey } from '@/store/persistence/activity';
import type { ProgressionView } from '@/hooks/useProgression';
import { countLabel } from '@/lib/utils/plural';

interface BoardAlert {
  id: string;
  tone: 'warn' | 'bad' | 'neutral' | 'good';
  text: string;
}

export interface DashboardAlertsProps {
  /** Reviews due by end of day, or null when the entitlement withholds them. */
  dueToday: number | null;
  /** The entitlement answer, so the all-clear line can tell hidden from empty. */
  memorization: { resolved: boolean; allowed: boolean };
  streak: number;
  activityDays: Record<string, number>;
  progression: Pick<ProgressionView, 'source'>;
  dailyCompletedToday: boolean;
  dailyDeclinedByServer: boolean;
  /** Same signed-in test as MemorizationUpsell — `allowed` is also false when the flag is off. */
  signedIn: boolean;
}

/**
 * The status line: what needs attention right now, urgent first, as one
 * scrollable row above the deck. Not a widget — a live region, so it wears the
 * chromeless `.lw--strip` variant.
 */
export function DashboardAlerts({
  dueToday,
  memorization,
  streak,
  activityDays,
  progression,
  dailyCompletedToday,
  dailyDeclinedByServer,
  signedIn,
}: DashboardAlertsProps) {
  const todayKey = dayKey(new Date());
  const alerts: BoardAlert[] = [];

  if (dueToday != null && dueToday > 0) {
    alerts.push({
      id: 'reviews-due',
      tone: 'warn',
      text: `${countLabel(dueToday, 'review')} due today`,
    });
  }
  if (streak > 0 && (activityDays[todayKey] ?? 0) === 0) {
    alerts.push({
      id: 'streak-risk',
      tone: 'bad',
      text: `${streak}-day streak at risk — no activity yet today`,
    });
  }
  if (progression.source === 'local') {
    alerts.push({
      id: 'local-progress',
      tone: 'neutral',
      text: 'Level estimated on this device — not confirmed by the server yet',
    });
  }
  if (dailyCompletedToday && dailyDeclinedByServer) {
    alerts.push({
      id: 'daily-unsynced',
      tone: 'neutral',
      text: 'Daily challenge done on this device only — no passing run on your account',
    });
  }
  if (alerts.length === 0) {
    // "Nothing overdue" is only true if the learner can SEE their review queue.
    // Three states, three answers: withheld says so, entitled gets the
    // all-clear, and while the answer is still outstanding the row renders
    // NOTHING rather than claiming a fact the page has not checked yet.
    if (!memorization.resolved) return null;
    alerts.push(
      memorization.allowed
        ? { id: 'all-clear', tone: 'good', text: 'All clear — nothing overdue' }
        : {
            id: 'reviews-gated',
            tone: 'neutral',
            text: signedIn
              ? 'Spaced review is unavailable right now'
              : 'Sign in free to see reviews',
          },
    );
  }

  return (
    <section className="lw lw--strip" aria-label="Alerts">
      {/* `role="status"` belongs on the live region, not the list: putting it
          on the <ul> replaced the implicit list role, which left every <li>
          without a list parent (axe `aria-allowed-role` + `listitem`). The
          wrapper announces changes and the list stays a list. */}
      <div role="status">
        {/* Wraps rather than scrolls: a horizontal scroller would put later
            alerts behind a gesture keyboard users cannot make, and there are
            never more than a handful of short pills to lay out. */}
        <ul className="lw-alerts">
          {alerts.map((alert) => (
            <li key={alert.id} className="lw-alerts__item" data-tone={alert.tone}>
              {alert.text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
