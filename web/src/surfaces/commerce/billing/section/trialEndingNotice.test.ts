import { describe, expect, it } from 'vitest';
import { trialEndingNotice } from './billingStatus';

const DAY = 86_400_000;

describe('trialEndingNotice', () => {
  // Local noon, so whole-day offsets land on predictable calendar days.
  const now = new Date(2026, 7, 11, 12, 0);
  const inDays = (n: number) => new Date(now.getTime() + n * DAY).toISOString();

  it('warns inside the last three days of a trial', () => {
    expect(trialEndingNotice('trialing', inDays(3), now)).toMatch(/in 3 days/);
    expect(trialEndingNotice('trialing', inDays(1.25), now)).toMatch(/tomorrow/);
    expect(trialEndingNotice('trialing', inDays(0.25), now)).toMatch(/today/);
  });

  it('counts calendar days, not 24-hour blocks', () => {
    // Local times: 23:00 tonight, the trial ends 22:00 tomorrow (23h away).
    const lateNight = new Date(2026, 10, 3, 23, 0);
    expect(
      trialEndingNotice('trialing', new Date(2026, 10, 4, 22, 0).toISOString(), lateNight),
    ).toMatch(/ends tomorrow/);
    // 47h away is the day after tomorrow, not "tomorrow".
    expect(
      trialEndingNotice('trialing', new Date(2026, 10, 5, 22, 0).toISOString(), lateNight),
    ).toMatch(/ends in 2 days/);
    expect(
      trialEndingNotice('trialing', new Date(2026, 10, 3, 23, 30).toISOString(), lateNight),
    ).toMatch(/ends today/);
  });

  it('names the date the trial ends', () => {
    const end = new Date(2026, 10, 4, 22, 0);
    const label = end.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    expect(
      trialEndingNotice('trialing', end.toISOString(), new Date(2026, 10, 3, 23, 0)),
    ).toContain(`(${label})`);
  });

  it('does not tell a trialer who already cancelled that their card is charged', () => {
    const notice = trialEndingNotice('trialing', inDays(1.25), now, true);
    expect(notice).toMatch(/tomorrow/);
    expect(notice).toMatch(/will not be charged/);
    expect(notice).not.toMatch(/charged then unless you cancel/);
  });

  it('stays quiet earlier in the trial', () => {
    // Nagging from day one trains people to ignore the banner that matters.
    expect(trialEndingNotice('trialing', inDays(4), now)).toBeNull();
    expect(trialEndingNotice('trialing', inDays(7), now)).toBeNull();
  });

  it('says nothing to anyone who is not trialing', () => {
    // Telling a paying subscriber their "trial" ends would be false, and a
    // free account has no trial to end.
    expect(trialEndingNotice('active', inDays(1), now)).toBeNull();
    expect(trialEndingNotice('none', inDays(1), now)).toBeNull();
    expect(trialEndingNotice('past_due', inDays(1), now)).toBeNull();
  });

  it('says nothing without a usable end date', () => {
    expect(trialEndingNotice('trialing', null, now)).toBeNull();
    expect(trialEndingNotice('trialing', undefined, now)).toBeNull();
    expect(trialEndingNotice('trialing', 'not-a-date', now)).toBeNull();
  });

  it('stops once the trial has already ended', () => {
    // After the end date the charge has happened; "your trial ends today" then
    // reads as a bug, and the past_due path owns anything that went wrong.
    expect(trialEndingNotice('trialing', inDays(-1), now)).toBeNull();
  });

  it('tells the reader both facts that matter: the charge and the way out', () => {
    const copy = trialEndingNotice('trialing', inDays(2), now) ?? '';
    expect(copy).toMatch(/charged/i);
    expect(copy).toMatch(/cancel/i);
  });
});
