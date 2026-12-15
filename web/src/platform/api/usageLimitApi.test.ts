import { describe, expect, it } from 'vitest';
import { premiumOperationRefusalMessage } from './learningApi';
import { parseUsageLimitDenial, usageLimitMessage, usageRefillLabel } from './usageLimitApi';

describe('parseUsageLimitDenial', () => {
  it('reads the shared 402 body', () => {
    expect(
      parseUsageLimitDenial(402, {
        reason: 'usage_limit_reached',
        key: 'timed_assessment_starts',
        limit: 3,
        period: 'week',
        resets_at: '2026-10-19T00:00:00Z',
        min_plan: 'pro',
      }),
    ).toEqual({
      key: 'timed_assessment_starts',
      limit: 3,
      period: 'week',
      resetsAt: '2026-10-19T00:00:00Z',
      minPlan: 'pro',
    });
  });

  it('ignores every other refusal', () => {
    expect(parseUsageLimitDenial(402, { reason: 'pro_required' })).toBeNull();
    expect(parseUsageLimitDenial(429, { reason: 'usage_limit_reached' })).toBeNull();
    expect(parseUsageLimitDenial(402, null)).toBeNull();
  });

  it('reads an unknown period as a day', () => {
    expect(parseUsageLimitDenial(402, { reason: 'usage_limit_reached' })?.period).toBe('day');
  });
});

describe('usageLimitMessage', () => {
  const now = new Date('2026-10-18T12:00:00Z');

  it('names the count, the period, and a same-day refill time', () => {
    const message = usageLimitMessage(
      { key: 'k', limit: 5, period: 'day', resetsAt: '2026-10-19T00:00:00Z' },
      'new boards',
      now,
    );
    expect(message).toMatch(/^You have used today's 5 free new boards\. They refill at /);
  });

  it('names the weekday for a weekly refill', () => {
    const message = usageLimitMessage(
      { key: 'k', limit: 3, period: 'week', resetsAt: '2026-10-19T00:00:00Z' },
      'timed assessments',
      new Date('2026-10-16T12:00:00Z'),
    );
    expect(message).toMatch(
      /^You have used this week's 3 free timed assessments\. They refill on /,
    );
  });

  it('has no refill for a total allowance', () => {
    expect(usageLimitMessage({ key: 'k', limit: 2, period: 'never' }, 'packs', now)).toBe(
      'You have used your 2 free packs.',
    );
  });

  it('drops a refill already in the past', () => {
    expect(usageRefillLabel('2026-10-17T00:00:00Z', now)).toBeNull();
  });
});

describe('premiumOperationRefusalMessage', () => {
  it('turns a spent allowance into the limit sentence plus the upgrade', () => {
    const message = premiumOperationRefusalMessage('printable-packs', {
      ok: false,
      status: 402,
      error: 'usage limit reached',
      usageLimit: { key: 'printable_pack_exports', limit: 10, period: 'month' },
    });
    expect(message).toBe(
      "You have used this month's 10 free printable packs. Pro raises the limit.",
    );
  });

  it('asks a guest to sign in', () => {
    expect(
      premiumOperationRefusalMessage('printable-packs', { ok: false, status: 401, error: 'x' }),
    ).toBe('Sign in free to use printable packs.');
  });

  it('keeps the generic line for anything else', () => {
    expect(
      premiumOperationRefusalMessage('timed-assessments', { ok: false, status: 500, error: 'x' }),
    ).toMatch(/could not be authorized/);
  });
});
