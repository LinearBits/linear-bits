import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import {
  createPromoCode,
  disableReferralCode,
  enableReferralCode,
  fetchReferralClaimExport,
  getReferralOverview,
  getReferralSettings,
  growthUnavailable,
  listPromoCodes,
  listPromoRedemptions,
  listReferralClaims,
  promoHeadline,
  updatePromoCode,
  updateReferralSettings,
} from './growthApi';
import {
  presetOfDraft,
  promoDraftForPreset,
  promoInputFromDraft,
  promoPatch,
  promoPreview,
  settingsDraftDirty,
  settingsDraftFrom,
  validatePromoDraft,
  validateReferralSettings,
} from './growthForms';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
}));

const request = vi.mocked(platformAuthRequest);

function ok(data: unknown, status = 200) {
  return { ok: true as const, status, data: data as never };
}

const rawCode = {
  id: 'p1',
  code: 'FREEMONTH',
  description: 'First month on us',
  trial_days: 30,
  plan_ids: null,
  intervals: ['month', 'year', 'decade'],
  new_customers_only: true,
  max_redemptions: null,
  per_customer_limit: 1,
  starts_at: null,
  expires_at: null,
  active: true,
  campaign: null,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
  archived_at: null,
  created_by_email: null,
  status: 'live',
  stats: null,
  share_path: '/pricing?promo=FREEMONTH',
};

beforeEach(() => request.mockReset());

describe('promo code client', () => {
  it('lists codes, normalising Go null slices and missing stats', async () => {
    request.mockResolvedValueOnce(ok({ items: [rawCode], total: 1 }));
    const res = await listPromoCodes({ q: ' free ', status: 'live' });
    expect(request.mock.lastCall?.[0]).toBe('/api/admin/growth/promo-codes?q=free&status=live');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const [code] = res.data.items;
    expect(code?.plan_ids).toEqual([]);
    expect(code?.intervals).toEqual(['month', 'year']);
    expect(code?.stats).toEqual({
      started: 0,
      trialing: 0,
      converted: 0,
      canceled: 0,
      expired: 0,
      redeemed: 0,
      conversion_rate: null,
    });
  });

  it('reads a null item list as empty and rejects a body without a total', async () => {
    request.mockResolvedValueOnce(ok({ items: null, total: 0 }));
    expect(await listPromoCodes()).toEqual({
      ok: true,
      status: 200,
      data: { items: [], total: 0 },
    });
    expect(request.mock.lastCall?.[0]).toBe('/api/admin/growth/promo-codes?status=all');

    request.mockResolvedValueOnce(ok({ items: [] }));
    expect(await listPromoCodes()).toEqual({
      ok: false,
      status: 200,
      error: 'Could not read the promo codes',
    });
  });

  it('creates with an idempotency key and patches by id', async () => {
    request.mockResolvedValueOnce(ok(rawCode, 201));
    const input = promoInputFromDraft(promoDraftForPreset('free_month'));
    const created = await createPromoCode(input, 'key-1');
    expect(created.ok).toBe(true);
    const [path, init] = request.mock.lastCall ?? [];
    expect(path).toBe('/api/admin/growth/promo-codes');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('key-1');
    expect(JSON.parse(String(init?.body))).toEqual(input);

    request.mockResolvedValueOnce(ok(rawCode));
    await updatePromoCode('p 1', { active: false });
    expect(request.mock.lastCall?.[0]).toBe('/api/admin/growth/promo-codes/p%201');
    expect(request.mock.lastCall?.[1]?.method).toBe('PATCH');
    expect(JSON.parse(String(request.mock.lastCall?.[1]?.body))).toEqual({ active: false });
  });

  it('pages redemptions', async () => {
    request.mockResolvedValueOnce(ok({ items: null, total: 3 }));
    const res = await listPromoRedemptions('p1', { start: 0, end: 25 });
    expect(request.mock.lastCall?.[0]).toBe(
      '/api/admin/growth/promo-codes/p1/redemptions?_start=0&_end=25',
    );
    expect(res).toEqual({ ok: true, status: 200, data: { items: [], total: 3 } });
  });
});

describe('referral client', () => {
  it('normalises the overview', async () => {
    request.mockResolvedValueOnce(
      ok({
        funnel: { visits: 10, claims: 4, activated: 2, converted: 1 },
        series: null,
        totals: null,
        top_referrers: [{ profile_id: 'r1', email: 'a@b.c', code: 'ABCD' }],
      }),
    );
    const res = await getReferralOverview(7);
    expect(request.mock.lastCall?.[0]).toBe('/api/admin/growth/referrals/overview?days=7');
    expect(res.ok && res.data.series).toEqual([]);
    expect(res.ok && res.data.totals.codes).toBe(0);
    expect(res.ok && res.data.top_referrers[0]).toMatchObject({
      profile_id: 'r1',
      code_disabled: false,
      visits: 0,
      last_claim_at: null,
    });
  });

  it('lists claims with paging and null flags', async () => {
    request.mockResolvedValueOnce(
      ok({ items: [{ id: 'c1', status: 'activated', flags: null }], total: 1 }),
    );
    const res = await listReferralClaims({ q: 'ada', status: 'activated', start: 50, end: 100 });
    expect(request.mock.lastCall?.[0]).toBe(
      '/api/admin/growth/referrals?q=ada&status=activated&_start=50&_end=100',
    );
    expect(res.ok && res.data.items[0]?.flags).toEqual([]);
  });

  it('walks claim pages for an export', async () => {
    request
      .mockResolvedValueOnce(ok({ items: [{ id: 'a' }, { id: 'b' }], total: 3 }))
      .mockResolvedValueOnce(ok({ items: [{ id: 'c' }], total: 3 }));
    const res = await fetchReferralClaimExport({ status: 'all' }, 2);
    expect(res.ok && res.data).toMatchObject({ total: 3, capped: true });
    expect(res.ok && res.data.rows.map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('reads and writes settings with a reason', async () => {
    const settings = {
      enabled: true,
      referee_reward: 'week',
      referrer_reward: 'month',
      reward_cap: 10,
      reward_window_days: 90,
      milestones: null,
      share_message: 'Hi',
      updated_at: '2026-10-01T00:00:00Z',
      updated_by_email: null,
    };
    request.mockResolvedValueOnce(ok(settings));
    const read = await getReferralSettings();
    expect(read.ok && read.data.milestones).toEqual([]);

    request.mockResolvedValueOnce(ok(settings));
    await updateReferralSettings(
      {
        enabled: false,
        referee_reward: 'week',
        referrer_reward: 'week',
        reward_cap: 5,
        reward_window_days: 30,
        milestones: [{ referrals: 3, reward: 'month' }],
        share_message: 'Join me',
      },
      'Pausing for the audit',
    );
    expect(request.mock.lastCall?.[1]?.method).toBe('PUT');
    expect(JSON.parse(String(request.mock.lastCall?.[1]?.body))).toMatchObject({
      enabled: false,
      reason: 'Pausing for the audit',
    });
  });

  it('disables with a reason and enables a code', async () => {
    request.mockResolvedValueOnce(ok({ code: 'ABCD', disabled_at: '2026-10-01T00:00:00Z' }));
    await disableReferralCode('ABCD', 'farmed');
    expect(request.mock.lastCall?.[0]).toBe('/api/admin/growth/referrals/codes/ABCD/disable');
    expect(JSON.parse(String(request.mock.lastCall?.[1]?.body))).toEqual({ reason: 'farmed' });

    request.mockResolvedValueOnce(ok({ code: 'ABCD', disabled_at: null }));
    const res = await enableReferralCode('ABCD');
    expect(res).toEqual({
      ok: true,
      status: 200,
      data: { code: 'ABCD', disabled_at: null, disabled_reason: null },
    });
  });

  it('treats a missing route as not installed', () => {
    expect(growthUnavailable({ ok: false, status: 404 })).toBe(true);
    expect(growthUnavailable({ ok: false, status: 501 })).toBe(true);
    expect(growthUnavailable({ ok: false, status: 500 })).toBe(false);
    expect(growthUnavailable({ ok: true, status: 200 })).toBe(false);
  });
});

describe('promo form rules', () => {
  it('words the headline like the learner route', () => {
    expect(promoHeadline(30)).toBe('First month free');
    expect(promoHeadline(28)).toBe('First month free');
    expect(promoHeadline(14)).toBe('First 2 weeks free');
    expect(promoHeadline(7)).toBe('First 7 days free');
  });

  it('validates the code pattern, limits and window', () => {
    const draft = promoDraftForPreset('free_month');
    expect(validatePromoDraft(draft)).toEqual({});
    expect(validatePromoDraft({ ...draft, code: 'ab' }).code).toMatch(/3–32/);
    expect(validatePromoDraft({ ...draft, code: '-BAD' }).code).toBeDefined();
    expect(validatePromoDraft({ ...draft, code: 'ab' }, true).code).toBeUndefined();
    expect(validatePromoDraft({ ...draft, trialDays: '400' }).trialDays).toBeDefined();
    expect(validatePromoDraft({ ...draft, planIds: [] }).planIds).toBeDefined();
    expect(validatePromoDraft({ ...draft, intervals: [] }).intervals).toBeDefined();
    expect(validatePromoDraft({ ...draft, maxRedemptions: '0' }).maxRedemptions).toBeDefined();
    expect(validatePromoDraft({ ...draft, perCustomerLimit: '11' }).perCustomerLimit).toBeDefined();
    expect(
      validatePromoDraft({ ...draft, startsAt: '2026-11-02T00:00', expiresAt: '2026-11-01T00:00' })
        .expiresAt,
    ).toBe('Must be after the start.');
  });

  it('builds the body, upper-casing the code and leaving a blank one out', () => {
    const draft = promoDraftForPreset('two_weeks');
    expect(promoInputFromDraft({ ...draft, code: ' spring-26 ', maxRedemptions: '100' })).toEqual({
      code: 'SPRING-26',
      description: '',
      trial_days: 14,
      plan_ids: ['pro'],
      intervals: ['month', 'year'],
      new_customers_only: true,
      max_redemptions: 100,
      per_customer_limit: 1,
      starts_at: null,
      expires_at: null,
      active: true,
      campaign: null,
    });
    expect(promoInputFromDraft(draft)).not.toHaveProperty('code');
  });

  it('follows hand edits back to Custom and previews the promise', () => {
    const draft = promoDraftForPreset('free_month');
    expect(presetOfDraft(draft)).toBe('free_month');
    expect(presetOfDraft({ ...draft, trialDays: '21' })).toBe('custom');
    expect(promoPreview(draft).sentence).toBe(
      'Customers enter a card and pay nothing for 30 days; then Pro monthly or yearly renews unless they cancel.',
    );
    expect(promoPreview({ ...draft, maxRedemptions: '50' }).terms).toContain(
      'Up to 50 redemptions',
    );
  });

  it('patches only changed fields', () => {
    const code = {
      ...rawCode,
      plan_ids: ['pro'],
      intervals: ['month', 'year'],
      stats: {
        started: 0,
        trialing: 0,
        converted: 0,
        canceled: 0,
        expired: 0,
        redeemed: 0,
        conversion_rate: null,
      },
    } as Parameters<typeof promoPatch>[0];
    const input = promoInputFromDraft({
      ...promoDraftForPreset('free_month'),
      description: 'First month on us',
      maxRedemptions: '20',
    });
    expect(promoPatch(code, input)).toEqual({ max_redemptions: 20 });
  });
});

describe('referral settings rules', () => {
  const saved = {
    enabled: true,
    referee_reward: 'week' as const,
    referrer_reward: 'week' as const,
    reward_cap: 10,
    reward_window_days: 90,
    milestones: [
      { referrals: 3, reward: 'two_week' as const },
      { referrals: 10, reward: 'month' as const },
    ],
    share_message: 'A free week of Pro.',
    updated_at: '',
    updated_by_email: null,
  };

  it('requires climbing milestones, bounded numbers, a message and a reason', () => {
    const draft = settingsDraftFrom(saved);
    expect(validateReferralSettings(draft, 'ok')).toEqual({});
    expect(validateReferralSettings(draft, ' ').reason).toBeDefined();
    const second = draft.milestones[1]!;
    const descending = {
      ...draft,
      milestones: [draft.milestones[0]!, { ...second, referrals: '2' }],
    };
    const errors = validateReferralSettings(descending, 'ok');
    expect(errors.milestoneRows?.[second.key]).toMatch(/more than 3/);
    expect(validateReferralSettings({ ...draft, rewardCap: '1001' }, 'ok').rewardCap).toBeDefined();
    expect(
      validateReferralSettings({ ...draft, rewardWindowDays: '0' }, 'ok').rewardWindowDays,
    ).toBeDefined();
    expect(
      validateReferralSettings({ ...draft, shareMessage: 'x'.repeat(281) }, 'ok').shareMessage,
    ).toBeDefined();
  });

  it('is clean when edited back to the saved values', () => {
    const draft = settingsDraftFrom(saved);
    expect(settingsDraftDirty(draft, saved)).toBe(false);
    expect(settingsDraftDirty({ ...draft, rewardCap: '11' }, saved)).toBe(true);
    expect(settingsDraftDirty({ ...draft, rewardCap: '10' }, saved)).toBe(false);
  });
});
