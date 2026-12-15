// @vitest-environment happy-dom

import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  claimReferral: vi.fn(),
  pendingCode: 'FRND2345' as string | null,
  refreshEntitlements: vi.fn(async () => true),
  refreshTokens: vi.fn(async () => {}),
}));

vi.mock('@/platform/api/referralsApi', () => ({ claimReferral: mocks.claimReferral }));
vi.mock('@/lib/analytics/acquisitionCampaign', () => ({
  pendingReferralCode: () => mocks.pendingCode,
  clearPendingReferralCode: () => {
    mocks.pendingCode = null;
  },
}));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ refresh: mocks.refreshEntitlements }),
}));
vi.mock('@/store/billing/tokensStore', () => ({ refreshTokens: mocks.refreshTokens }));

const { claimPendingReferral } = await import('./accountEntry');
const { AccessGrantRefresh } = await import('./AccessGrantRefresh');

describe('referral claim access refresh', () => {
  beforeEach(() => {
    mocks.pendingCode = 'FRND2345';
    mocks.claimReferral.mockReset();
    mocks.refreshEntitlements.mockClear();
    mocks.refreshTokens.mockClear();
  });

  it('re-reads profile, plan and wallet once a claim grants the Pro week', async () => {
    const refreshProfile = vi.fn(async () => {});
    render(<AccessGrantRefresh refreshProfile={refreshProfile} />);
    mocks.claimReferral.mockResolvedValue({ ok: true, status: 200, data: { plan_id: 'pro' } });

    await expect(claimPendingReferral()).resolves.toBe(true);
    await waitFor(() => expect(mocks.refreshTokens).toHaveBeenCalledTimes(1));
    expect(refreshProfile).toHaveBeenCalledTimes(1);
    expect(mocks.refreshEntitlements).toHaveBeenCalledTimes(1);
  });

  it('refreshes nothing when the claim is refused', async () => {
    const refreshProfile = vi.fn(async () => {});
    render(<AccessGrantRefresh refreshProfile={refreshProfile} />);
    mocks.claimReferral.mockResolvedValue({ ok: false, status: 409, error: 'already claimed' });

    await expect(claimPendingReferral()).resolves.toBe(false);
    expect(refreshProfile).not.toHaveBeenCalled();
    expect(mocks.refreshEntitlements).not.toHaveBeenCalled();
  });
});
