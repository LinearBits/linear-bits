/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const api = vi.hoisted(() => ({
  createPrepPlan: vi.fn(),
  updatePrepPlan: vi.fn(),
  listPrepPlans: vi.fn(),
  getPrepPlan: vi.fn(),
}));

const analytics = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/lib/analytics/track', () => ({ track: analytics.track }));

vi.mock('@/platform/api/prepPlansApi', () => ({
  createPrepPlan: api.createPrepPlan,
  updatePrepPlan: api.updatePrepPlan,
  listPrepPlans: api.listPrepPlans,
  getPrepPlan: api.getPrepPlan,
}));

import { setPlatformFetchAudience } from '@/platform/api/platformClient';
import {
  clearAllGuestData,
  migrateGuestData,
  resetGuestConversionReportForTests,
} from './migrateGuestData';
import { accountLocalKey } from '@/lib/persistence/moduleState';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { planActivePointer } from '@/store/study/planActivePointer';
import {
  clearGuestPrepPlans,
  createGuestPrepPlan,
  listGuestPrepPlans,
  updateGuestPrepPlan,
} from '@/store/guestPersistence/prepPlansStore';

const templateOpts = { sourceTemplateId: 'graphs-deep-dive' };

describe('templates a guest saved', () => {
  afterEach(() => {
    resetAccountSessionForTests();
    localStorage.clear();
  });

  it('go to the account that signs in, and not to the next one on this browser', async () => {
    resetAccountSessionForTests();
    localStorage.clear();
    const key = 'linearbits:mod:templates-learn:coach-prompts';
    const at = '2026-12-27T10:00:00.000Z';
    const mine = {
      id: 'my-1',
      surface: 'coach-prompts',
      title: 'My prompt',
      payload: { prompt: 'Explain heaps' },
      createdAt: at,
      updatedAt: at,
    };
    localStorage.setItem(key, JSON.stringify({ items: [mine] }));
    publishAccountSession({ id: 'user-1', anonymous: false });
    await migrateGuestData({ canPlans: false, userId: 'user-1' });
    expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem(accountLocalKey(key, 'user-1'))).toContain('Explain heaps');
  });
});

describe('migrateGuestData failure accounting', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
    planActivePointer.clear();
    api.createPrepPlan.mockReset();
    api.updatePrepPlan.mockReset();
    api.updatePrepPlan.mockResolvedValue({ ok: true, data: {} });
    api.listPrepPlans.mockReset();
    // Default: an account with no plans yet, so dedupe never suppresses an upload.
    api.listPrepPlans.mockResolvedValue({ ok: true, data: [] });
    api.getPrepPlan.mockReset();
  });

  it('reports plans whose upload failed instead of silently dropping them', async () => {
    createGuestPrepPlan('Keeps failing', ['two-sum'], templateOpts);
    api.createPrepPlan.mockResolvedValue({ ok: false, error: 'network' });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(result.prepPlans).toBe(0);
    expect(result.failedPlans).toBe(1);
    // The plan never reached the server, so it must still be on the device.
    expect(listGuestPrepPlans()).toHaveLength(1);
  });

  it('counts one guest_to_account per account across retried passes', async () => {
    const runtime = createTestRuntime();
    resetGuestConversionReportForTests(runtime);
    analytics.track.mockClear();
    // A legacy plan the cloud never takes leaves every pass on 'retry'.
    createGuestPrepPlan('Legacy manual', ['two-sum']);

    await migrateGuestData({ canPlans: true, userId: 'user-1', runtime });
    await migrateGuestData({ canPlans: true, userId: 'user-1', runtime });
    await migrateGuestData({ canPlans: false, userId: 'user-1', runtime });

    expect(
      analytics.track.mock.calls.filter(([event]) => event === 'guest_to_account'),
    ).toHaveLength(1);
  });

  it('fails legacy guest plans that have no source template and no generated stamp', async () => {
    createGuestPrepPlan('Legacy manual', ['two-sum']);

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(result.prepPlans).toBe(0);
    expect(result.failedPlans).toBe(1);
    expect(api.createPrepPlan).not.toHaveBeenCalled();
    expect(listGuestPrepPlans()).toHaveLength(1);
  });

  it('uploads generated guest sessions without a template id', async () => {
    createGuestPrepPlan('60-min session · Jul 24', ['two-sum', 'lru-cache'], {
      origin: 'generated',
      generationParams: { budgetMinutes: 60, seed: 'guest:2026-07-24:0' },
    });
    api.createPrepPlan.mockResolvedValue({
      ok: true,
      data: { id: 'server-gen', items: [{ itemId: 'two-sum' }, { itemId: 'lru-cache' }] },
    });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(result).toEqual({ prepPlans: 1, failedPlans: 0, skippedPlans: false });
    expect(api.createPrepPlan).toHaveBeenCalledWith(
      '60-min session · Jul 24',
      ['two-sum', 'lru-cache'],
      {
        origin: 'generated',
        generationParams: { budgetMinutes: 60, seed: 'guest:2026-07-24:0' },
      },
    );
    expect(listGuestPrepPlans()).toHaveLength(0);
  });

  it('counts a plan whose follow-up update failed as failed, not migrated', async () => {
    const plan = createGuestPrepPlan('Has progress', ['two-sum'], templateOpts);
    updateGuestPrepPlan(plan.id, { completedItems: ['two-sum'] });
    api.createPrepPlan.mockResolvedValue({
      ok: true,
      data: { id: 'server-1', items: [{ itemId: 'two-sum' }] },
    });
    api.updatePrepPlan.mockResolvedValue({ ok: false, error: 'network' });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(result.prepPlans).toBe(0);
    expect(result.failedPlans).toBe(1);
    expect(api.createPrepPlan).toHaveBeenCalledWith('Has progress', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'graphs-deep-dive',
    });
  });

  it('finishes the first cloud copy of a generated session on retry instead of filing another', async () => {
    const plan = createGuestPrepPlan('60-min session · Jul 24', ['two-sum', 'lru-cache'], {
      origin: 'generated',
      generationParams: { budgetMinutes: 60, seed: 'guest:2026-07-24:0' },
    });
    updateGuestPrepPlan(plan.id, { completedItems: ['two-sum'] });
    api.createPrepPlan.mockResolvedValue({
      ok: true,
      data: { id: 'server-gen', items: [{ itemId: 'two-sum' }, { itemId: 'lru-cache' }] },
    });
    api.updatePrepPlan.mockResolvedValueOnce({ ok: false, error: 'network' });

    const first = await migrateGuestData({ canPlans: true, userId: 'user-1' });
    expect(first.failedPlans).toBe(1);
    expect(listGuestPrepPlans()).toHaveLength(1);

    api.getPrepPlan.mockResolvedValue({
      ok: true,
      data: {
        id: 'server-gen',
        items: [
          { itemId: 'two-sum', completed: false },
          { itemId: 'lru-cache', completed: false },
        ],
      },
    });
    const second = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(api.createPrepPlan).toHaveBeenCalledTimes(1);
    expect(api.updatePrepPlan).toHaveBeenLastCalledWith('server-gen', {
      completedAdd: ['two-sum'],
    });
    expect(second).toEqual({ prepPlans: 1, failedPlans: 0, skippedPlans: false });
    expect(listGuestPrepPlans()).toHaveLength(0);
  });

  it('reports success with no failures when every plan uploads', async () => {
    createGuestPrepPlan('Works', ['two-sum'], templateOpts);
    api.createPrepPlan.mockResolvedValue({
      ok: true,
      data: { id: 'server-1', items: [{ itemId: 'two-sum' }] },
    });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(result).toEqual({ prepPlans: 1, failedPlans: 0, skippedPlans: false });
    expect(listGuestPrepPlans()).toHaveLength(0);
  });

  it('merges into the account copy instead of filing a second free practice plan', async () => {
    const local = createGuestPrepPlan('Free Practice Plan', ['two-sum-sorted', 'binary-search'], {
      sourceTemplateId: 'free-practice',
    });
    updateGuestPrepPlan(local.id, { completedItems: ['binary-search'] });
    planActivePointer.write({ planId: local.id, running: true, index: 1 });
    api.listPrepPlans.mockResolvedValue({
      ok: true,
      data: [{ id: 'cloud-free', title: 'Free Practice Plan', sourceTemplateId: 'free-practice' }],
    });
    api.getPrepPlan.mockResolvedValue({
      ok: true,
      data: {
        id: 'cloud-free',
        items: [
          { itemId: 'two-sum-sorted', completed: true },
          { itemId: 'binary-search', completed: false },
        ],
      },
    });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(api.createPrepPlan).not.toHaveBeenCalled();
    // Progress from both copies survives the merge.
    expect(api.updatePrepPlan).toHaveBeenCalledWith('cloud-free', {
      completedAdd: ['binary-search'],
    });
    expect(result).toEqual({ prepPlans: 1, failedPlans: 0, skippedPlans: false });
    expect(listGuestPrepPlans()).toHaveLength(0);
    // The pointer follows the surviving cloud plan, not the deleted local one.
    expect(planActivePointer.read()?.planId).toBe('cloud-free');
  });

  it('folds a second local copy of one template into the first upload', async () => {
    createGuestPrepPlan('Free Practice Plan', ['two-sum-sorted'], {
      sourceTemplateId: 'free-practice',
    });
    createGuestPrepPlan('Free Practice Plan', ['two-sum-sorted'], {
      sourceTemplateId: 'free-practice',
    });
    api.createPrepPlan.mockResolvedValue({
      ok: true,
      data: { id: 'cloud-free', items: [{ itemId: 'two-sum-sorted' }] },
    });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(api.createPrepPlan).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ prepPlans: 2, failedPlans: 0, skippedPlans: false });
    expect(listGuestPrepPlans()).toHaveLength(0);
  });

  it('holds template uploads back when the account list cannot be read', async () => {
    createGuestPrepPlan('Free Practice Plan', ['two-sum-sorted'], {
      sourceTemplateId: 'free-practice',
    });
    api.listPrepPlans.mockResolvedValue({ ok: false, error: 'network' });

    const result = await migrateGuestData({ canPlans: true, userId: 'user-1' });

    // Uploading blind is how duplicates get made; the copy stays for a retry.
    expect(api.createPrepPlan).not.toHaveBeenCalled();
    expect(result.failedPlans).toBe(1);
    expect(listGuestPrepPlans()).toHaveLength(1);
  });

  it('rewrites the active-plan pointer from a guest id to the cloud id', async () => {
    const local = createGuestPrepPlan('Works', ['two-sum'], templateOpts);
    planActivePointer.write({ planId: local.id, running: true, index: 1 });
    api.createPrepPlan.mockResolvedValue({
      ok: true,
      data: { id: 'server-1', items: [{ itemId: 'two-sum' }] },
    });

    await migrateGuestData({ canPlans: true, userId: 'user-1' });

    expect(planActivePointer.read()).toEqual({
      planId: 'server-1',
      running: true,
      index: 1,
    });
  });
});

describe('cross-account claim', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
    planActivePointer.clear();
    api.createPrepPlan.mockReset();
    api.updatePrepPlan.mockReset();
    api.updatePrepPlan.mockResolvedValue({ ok: true, data: {} });
    api.listPrepPlans.mockReset();
  });

  it('does not upload a plan stranded by another account to the next signer', async () => {
    createGuestPrepPlan('Stranded', ['two-sum'], templateOpts);

    // Account A tries first and the upload fails, so the plan stays on device.
    api.listPrepPlans.mockResolvedValue({ ok: true, data: [] });
    api.createPrepPlan.mockResolvedValue({ ok: false });
    const first = await migrateGuestData({ canPlans: true, userId: 'user-a' });
    expect(first.prepPlans).toBe(0);
    expect(first.failedPlans).toBe(1);
    expect(listGuestPrepPlans()).toHaveLength(1);

    // Account B signs in on the same browser. The plan is A's work now.
    api.createPrepPlan.mockReset();
    api.createPrepPlan.mockResolvedValue({ ok: true, data: { id: 'cloud-1' } });
    const second = await migrateGuestData({ canPlans: true, userId: 'user-b' });

    expect(api.createPrepPlan).not.toHaveBeenCalled();
    expect(second.prepPlans).toBe(0);
    // Still on the device — kept for A to retry, never destroyed.
    expect(listGuestPrepPlans()).toHaveLength(1);
  });

  it('still lets the claiming account retry its own stranded plan', async () => {
    createGuestPrepPlan('Retry me', ['two-sum'], templateOpts);

    api.listPrepPlans.mockResolvedValue({ ok: true, data: [] });
    api.createPrepPlan.mockResolvedValue({ ok: false });
    await migrateGuestData({ canPlans: true, userId: 'user-a' });
    expect(listGuestPrepPlans()).toHaveLength(1);

    api.createPrepPlan.mockReset();
    api.createPrepPlan.mockResolvedValue({ ok: true, data: { id: 'cloud-1' } });
    const retry = await migrateGuestData({ canPlans: true, userId: 'user-a' });

    expect(retry.prepPlans).toBe(1);
    expect(listGuestPrepPlans()).toHaveLength(0);
  });

  it('aborts mid-migration when the active audience switches to another account', async () => {
    setPlatformFetchAudience('user:user-a');
    try {
      const plan1 = createGuestPrepPlan('Plan 1', ['two-sum'], templateOpts);
      createGuestPrepPlan('Plan 2', ['lru-cache'], { sourceTemplateId: 'trees-deep-dive' });
      planActivePointer.write({ planId: plan1.id, running: true, index: 0 });
      api.listPrepPlans.mockResolvedValue({ ok: true, data: [] });
      api.createPrepPlan.mockImplementationOnce(async () => {
        setPlatformFetchAudience('user:user-b');
        return { ok: true, data: { id: 'cloud-1', items: [{ itemId: 'two-sum' }] } };
      });

      const res = await migrateGuestData({ canPlans: true, userId: 'user-a' });

      expect(api.createPrepPlan).toHaveBeenCalledTimes(1);
      expect(res.prepPlans).toBe(0);
      expect(res.failedPlans).toBe(2);
      expect(planActivePointer.read()?.planId).toBe(plan1.id);
      // Remaining guest plans were NOT claimed under user-a while user-b is active.
      expect(listGuestPrepPlans().every((p) => !p.claimedBy)).toBe(true);
    } finally {
      setPlatformFetchAudience('anon');
    }
  });
});

describe('clearAllGuestData', () => {
  beforeEach(() => {
    localStorage.clear();
    clearGuestPrepPlans();
  });

  it('never deletes guest plans that were never uploaded', () => {
    createGuestPrepPlan('Unmigrated', ['two-sum'], templateOpts);

    clearAllGuestData();

    expect(listGuestPrepPlans()).toHaveLength(1);
  });
});
