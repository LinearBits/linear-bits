// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { dayKey } from '@/store/persistence/activity';
import { DashboardAlerts, type DashboardAlertsProps } from './DashboardAlerts';

function renderAlerts(overrides: Partial<DashboardAlertsProps> = {}) {
  return render(
    <DashboardAlerts
      dueToday={1}
      memorization={{ resolved: true, allowed: true }}
      streak={2}
      activityDays={{}}
      progression={{ source: 'server' }}
      dailyCompletedToday={false}
      dailyDeclinedByServer={false}
      signedIn={false}
      {...overrides}
    />,
  );
}

describe('DashboardAlerts', () => {
  it('raises due-review and streak-risk alerts', () => {
    renderAlerts();
    expect(screen.getByText('1 review due today')).toBeTruthy();
    // streak=2 with no activity today → the streak alarm fires.
    expect(screen.getByText(/2-day streak at risk/)).toBeTruthy();
  });

  it('flags device-local progression and unsynced daily completions', () => {
    renderAlerts({
      progression: { source: 'local' },
      dailyCompletedToday: true,
      dailyDeclinedByServer: true,
    });
    expect(screen.getByText(/estimated on this device/i)).toBeTruthy();
    expect(screen.getByText(/done on this device only/i)).toBeTruthy();
  });

  it('does not claim the review queue is clear when memorization is gated', () => {
    renderAlerts({
      dueToday: null,
      memorization: { resolved: true, allowed: false },
      streak: 0,
    });
    expect(screen.getByText('Sign in free to see reviews')).toBeTruthy();
    expect(screen.queryByText(/All clear/)).toBeNull();
  });

  it('tells a signed-in learner that reviews are paused, not that they need to sign in', () => {
    renderAlerts({
      dueToday: null,
      memorization: { resolved: true, allowed: false },
      streak: 0,
      signedIn: true,
    });
    expect(screen.getByText('Spaced review is unavailable right now')).toBeTruthy();
    expect(screen.queryByText('Sign in free to see reviews')).toBeNull();
    expect(screen.queryByText(/All clear/)).toBeNull();
  });

  it('says nothing at all while the entitlement is unresolved', () => {
    // "Nothing overdue" is a claim about a queue the page has not been allowed
    // to read yet, so the row renders no element rather than a false all-clear.
    const { container } = renderAlerts({
      dueToday: null,
      memorization: { resolved: false, allowed: false },
      streak: 0,
    });
    expect(container.firstChild).toBeNull();
  });

  it('still reports a real alert while the entitlement is unresolved', () => {
    // Only the review CLAIM is unverifiable; a streak at risk is not.
    renderAlerts({
      dueToday: null,
      memorization: { resolved: false, allowed: false },
      streak: 4,
    });
    expect(screen.getByText(/4-day streak at risk/)).toBeTruthy();
    expect(screen.queryByText(/All clear/)).toBeNull();
  });

  it('drops the streak alarm once today has activity', () => {
    renderAlerts({ dueToday: 0, activityDays: { [dayKey(new Date())]: 3 } });
    expect(screen.queryByText(/streak at risk/)).toBeNull();
    expect(screen.getByText('All clear — nothing overdue')).toBeTruthy();
  });

  it('keeps role="status" on the wrapper so the list stays a list', () => {
    const { container } = renderAlerts();
    const live = container.querySelector('[role="status"]')!;
    expect(live.tagName).toBe('DIV');
    expect(container.querySelector('ul')?.getAttribute('role')).toBeNull();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
  });
});
