import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  adjustUserCredits,
  changeUserSubscription,
  extendUserTrial,
  getAdminUserBillingResult,
  getUserCredits,
  getUserPayments,
  refundUserCharge,
  resyncUserBilling,
} from './billingUserApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
}));

/**
 * The ids are UUIDs in practice, but `UserAccountOpsPanel` encodes them into the
 * `/billing?open=` deep link, so an encoded id round-trips back into these
 * helpers. One helper encoding and seven not taught two rules for one value —
 * on the credit and refund routes, where a mis-parsed segment hits the wrong
 * record.
 */
const dirtyId = 'a b/c?d';
const encoded = encodeURIComponent(dirtyId);

beforeEach(() => {
  vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: null });
  vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: null });
});

const readPath = () => vi.mocked(platformFetchStatus).mock.calls[0]![0];
const writePath = () => vi.mocked(platformAuthRequest).mock.calls[0]![0];

describe('billingUserApi profile-id encoding', () => {
  it.each([
    [
      'billing read',
      () => getAdminUserBillingResult(dirtyId),
      readPath,
      `/api/admin/users/${encoded}/billing`,
    ],
    [
      'credits read',
      () => getUserCredits(dirtyId),
      readPath,
      `/api/admin/users/${encoded}/credits`,
    ],
    [
      'payments read',
      () => getUserPayments(dirtyId),
      readPath,
      `/api/billing/admin/payments/${encoded}`,
    ],
  ])('encodes the path segment on the %s', async (_label, call, path, expected) => {
    vi.mocked(platformFetchStatus).mockClear();
    await call();
    expect(path()).toBe(expected);
  });

  it.each([
    [
      'credit adjustment',
      () => adjustUserCredits(dirtyId, 5, 'goodwill', 'key-1'),
      `/api/admin/users/${encoded}/credits`,
    ],
    ['re-sync', () => resyncUserBilling(dirtyId), `/api/billing/admin/resync/${encoded}`],
    [
      'refund',
      () => refundUserCharge(dirtyId, { chargeId: 'ch_1', reason: '', note: '' }, 'key-1'),
      `/api/billing/admin/refund/${encoded}`,
    ],
    [
      'subscription change',
      () => changeUserSubscription(dirtyId, { resume: true }),
      `/api/billing/admin/cancel/${encoded}`,
    ],
    [
      'trial extension',
      () => extendUserTrial(dirtyId, 7, '', 'key-1'),
      `/api/billing/admin/trial/${encoded}`,
    ],
  ])('encodes the path segment on the %s', async (_label, call, expected) => {
    vi.mocked(platformAuthRequest).mockClear();
    await call();
    expect(writePath()).toBe(expected);
  });
});

describe('billing response contracts', () => {
  it('sends the operator intent key with a trial extension', async () => {
    vi.mocked(platformAuthRequest).mockClear();
    vi.mocked(platformAuthRequest).mockResolvedValue({
      ok: true,
      status: 200,
      data: { trial_end: '2026-08-25T00:00:00Z', status: 'trialing' },
    });

    await extendUserTrial('u1', 7, 'waiting on us', 'intent-1');

    expect(platformAuthRequest).toHaveBeenCalledWith(
      '/api/billing/admin/trial/u1',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Idempotency-Key': 'intent-1' },
        body: JSON.stringify({ days: 7, reason: 'waiting on us' }),
      }),
    );
  });

  it('rejects a billing read without the period end field', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { plan_id: 'pro', subscription_status: 'comp' },
    });

    await expect(getAdminUserBillingResult('u1')).resolves.toMatchObject({ ok: false });
  });

  it('rejects a billing read for another account', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        profile_id: 'other',
        plan_id: 'pro',
        subscription_status: 'comp',
        current_period_end: null,
      },
    });

    await expect(getAdminUserBillingResult('u1')).resolves.toMatchObject({ ok: false });
  });

  it('rejects a resync response for another account', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({
      ok: true,
      status: 200,
      data: { profile_id: 'other', plan_id: 'pro', subscription_status: 'active' },
    });

    await expect(resyncUserBilling('u1')).resolves.toMatchObject({ ok: false });
  });
});
