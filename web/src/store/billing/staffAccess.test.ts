import { describe, expect, it } from 'vitest';
import { staffAccess, staffIdentity, staffPlanCardFlags } from '@/store/billing/staffAccess';

describe('staffAccess', () => {
  it('is true only for is_admin', () => {
    expect(staffAccess(true)).toBe(true);
    expect(staffAccess(false)).toBe(false);
    expect(staffAccess(undefined)).toBe(false);
    expect(staffAccess(null)).toBe(false);
  });
});

describe('staffIdentity', () => {
  it('honors admin_role when is_admin is unset', () => {
    expect(staffIdentity({ admin_role: 'owner' })).toBe(true);
    expect(staffIdentity({ admin_role: 'admin' })).toBe(true);
    expect(staffIdentity({ is_admin: true })).toBe(true);
    expect(staffIdentity({ admin_role: '' })).toBe(false);
    expect(staffIdentity(null)).toBe(false);
  });

  it('includes support and editor staff roles, matching Profile.HasStaffEntitlements in Go', () => {
    expect(staffIdentity({ admin_role: 'support' })).toBe(true);
    expect(staffIdentity({ admin_role: 'editor' })).toBe(true);
  });
});

describe('staffPlanCardFlags', () => {
  it('does not mark Pro as the current plan for an admin', () => {
    expect(staffPlanCardFlags(true, true, 'free', { id: 'pro', priceCents: 1700 })).toEqual({
      isCurrent: false,
      isPlanActive: false,
      accessIncluded: true,
    });
    expect(staffPlanCardFlags(true, true, 'free', { id: 'free', priceCents: 0 })).toEqual({
      isCurrent: false,
      isPlanActive: false,
      accessIncluded: false,
    });
  });

  it('keeps ordinary membership flags for a metered account', () => {
    expect(staffPlanCardFlags(false, true, 'free', { id: 'free', priceCents: 0 })).toEqual({
      isCurrent: true,
      isPlanActive: false,
      accessIncluded: false,
    });
    expect(staffPlanCardFlags(false, true, 'pro', { id: 'pro', priceCents: 1700 })).toEqual({
      isCurrent: false,
      isPlanActive: true,
      accessIncluded: false,
    });
  });
});
