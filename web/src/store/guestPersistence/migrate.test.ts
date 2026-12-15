import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildMigrationMessage, migrateGuestData } from '@/shell/auth/migrateGuestData';
import {
  clearGuestPrepPlans,
  createGuestPrepPlan,
  listGuestPrepPlans,
} from '@/store/guestPersistence';
import {
  claimGuestPrepPlans,
  listMigratableGuestPrepPlans,
} from '@/store/guestPersistence/prepPlansStore';
import {
  getPendingGuestCounts,
  hasPendingGuestData,
} from '@/store/guestPersistence/pendingSummary';
import { guestPlanRepository } from '@/surfaces/learning/learn/plans/data/planRepository';
import { STORAGE_KEYS } from '@/store/storageKeys';

vi.mock('@/surfaces/learning/learn/plans/data/prepPlansApi', () => ({
  createPrepPlan: vi.fn(),
  updatePrepPlan: vi.fn(),
}));

const emptyMigration = {
  prepPlans: 0,
  failedPlans: 0,
  skippedPlans: false,
};

describe('buildMigrationMessage', () => {
  it('returns null when nothing migrated or skipped', () => {
    expect(buildMigrationMessage({ ...emptyMigration })).toBeNull();
  });

  it('summarizes migrated prep plans', () => {
    expect(buildMigrationMessage({ ...emptyMigration, prepPlans: 2 })).toBe(
      'Saved 2 Practice plans to your account.',
    );
  });

  it('stays neutral when plans were skipped — plans are a free-account feature', () => {
    expect(buildMigrationMessage({ ...emptyMigration, skippedPlans: true })).toBe(
      'Signed in. Practice will sync once your account finishes loading.',
    );
  });
});

describe('migrateGuestData', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
    vi.clearAllMocks();
  });

  it('skips migration when plans are not entitled', async () => {
    createGuestPrepPlan('Interview sprint');
    const result = await migrateGuestData({ canPlans: false, userId: 'user-1' });
    expect(result.prepPlans).toBe(0);
    expect(result.skippedPlans).toBe(true);
    expect(listGuestPrepPlans()).toHaveLength(1);
  });
});

describe('guest persistence stores', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
  });

  it('persists guest prep plans to localStorage', () => {
    createGuestPrepPlan('Interview sprint');
    expect(listGuestPrepPlans()).toHaveLength(1);
    expect(localStorage.getItem(STORAGE_KEYS.GUEST_PREP_PLANS)).toBeTruthy();
  });

  it('stops counting a plan another account already claimed as pending guest work', () => {
    createGuestPrepPlan('Interview sprint');
    expect(getPendingGuestCounts().prepPlans).toBe(1);
    expect(hasPendingGuestData()).toBe(true);

    // A failed migration stamps the survivors with the account that tried.
    claimGuestPrepPlans('user-1');

    // The next signer cannot migrate it, so promising them a sync would lie.
    expect(listMigratableGuestPrepPlans('user-2')).toHaveLength(0);
    expect(getPendingGuestCounts().prepPlans).toBe(0);
    expect(hasPendingGuestData()).toBe(false);
    // The owning account still retries it, and the plan is never destroyed.
    expect(listMigratableGuestPrepPlans('user-1')).toHaveLength(1);
    expect(listGuestPrepPlans()).toHaveLength(1);
  });

  it('hides a claimed plan from guest browsing but still resolves it by id', async () => {
    const plan = createGuestPrepPlan('Interview sprint');
    expect(await guestPlanRepository.summaries()).toHaveLength(1);

    claimGuestPrepPlans('user-1');

    // The next visitor on a shared browser must not see, edit or delete it.
    expect(await guestPlanRepository.summaries()).toEqual([]);
    expect(await guestPlanRepository.list()).toEqual([]);
    // But the owner's cloud pointer still carries the local id, and that is how
    // they get their own stranded plan back.
    expect((await guestPlanRepository.get(plan.id))?.id).toBe(plan.id);
  });
});
