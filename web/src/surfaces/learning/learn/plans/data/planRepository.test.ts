/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';

beforeEach(() => {
  setLiveCatalog(staticCatalog, 'static');
});

vi.mock('./prepPlansApi', () => ({
  listPrepPlans: vi.fn(),
  listFullPrepPlans: vi.fn(),
  createPrepPlan: vi.fn(),
  getPrepPlan: vi.fn(),
  updatePrepPlan: vi.fn(),
  deletePrepPlan: vi.fn(),
  setPrepPlanArchived: vi.fn(),
}));

vi.mock('@/platform', () => ({
  platformFetchResult: vi.fn(),
}));

vi.mock('@/store/persistence/progress', () => ({
  progressSnapshot: vi.fn(() => ({ stats: {}, mistakes: [] })),
}));

vi.mock('@/store/persistence/srs', () => ({
  srsSnapshot: vi.fn(() => ({ cards: {} })),
}));

import { platformFetchResult } from '@/platform';
import { progressSnapshot } from '@/store/persistence/progress';
import { srsSnapshot } from '@/store/persistence/srs';
import {
  createPrepPlan,
  deletePrepPlan,
  getPrepPlan,
  listFullPrepPlans,
  listPrepPlans,
  setPrepPlanArchived,
  updatePrepPlan,
} from './prepPlansApi';
import {
  resetMemorizationGateForTests,
  setMemorizationAllowed,
} from '@/store/study/memorizationGate';
import {
  cloudPlanRepository,
  createTemporaryPlanRepository,
  generateLocalSession,
  guestPlanRepository,
  PlanNotFoundError,
} from './planRepository';

const mockFetch = vi.mocked(platformFetchResult);
const mockList = vi.mocked(listPrepPlans);
const mockListFull = vi.mocked(listFullPrepPlans);
const mockCreate = vi.mocked(createPrepPlan);
const mockGet = vi.mocked(getPrepPlan);
const mockUpdate = vi.mocked(updatePrepPlan);
const mockDelete = vi.mocked(deletePrepPlan);
const mockArchive = vi.mocked(setPrepPlanArchived);

describe('cloudPlanRepository', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockList.mockReset();
    mockListFull.mockReset();
    mockCreate.mockReset();
    mockGet.mockReset();
    mockUpdate.mockReset();
    mockDelete.mockReset();
    mockArchive.mockReset();
  });

  it('archives and restores through the API, never deleting', async () => {
    mockArchive.mockResolvedValue({ ok: true, status: 200, data: { ok: true, archivedAt: 't' } });
    expect(await cloudPlanRepository.setArchived('p1', true)).toBe(true);
    expect(mockArchive).toHaveBeenLastCalledWith('p1', true);
    mockArchive.mockResolvedValue({ ok: true, status: 200, data: { ok: true, archivedAt: null } });
    expect(await cloudPlanRepository.setArchived('p1', false)).toBe(true);
    expect(mockArchive).toHaveBeenLastCalledWith('p1', false);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('reports a foreign or missing plan as not archived and throws on outages', async () => {
    mockArchive.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    expect(await cloudPlanRepository.setArchived('p1', true)).toBe(false);
    mockArchive.mockResolvedValue({ ok: false, status: 503, error: 'down' });
    await expect(cloudPlanRepository.setArchived('p1', true)).rejects.toThrow('down');
    mockArchive.mockClear();
    expect(await cloudPlanRepository.setArchived('local-abc', true)).toBe(false);
    expect(mockArchive).not.toHaveBeenCalled();
  });

  it('lists summaries', async () => {
    mockList.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ id: 'p1', title: 'Comcast', itemCount: 2, completedCount: 1, updatedAt: 't' }],
    });
    const rows = await cloudPlanRepository.summaries();
    expect(rows).toHaveLength(1);
  });

  it('lists full plans in one request', async () => {
    mockListFull.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          id: 'p1',
          ownerProfileId: 'u1',
          title: 'Comcast',
          notes: '',
          items: [{ itemId: 'two-sum', position: 0, completed: false }],
          createdAt: 't',
          updatedAt: 't',
        },
      ],
    });
    const plans = await cloudPlanRepository.list();
    expect(mockGet).not.toHaveBeenCalled();
    expect(plans).toHaveLength(1);
    expect(plans[0]?.title).toBe('Comcast');
  });

  it('throws when the full list fails', async () => {
    mockListFull.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    await expect(cloudPlanRepository.list()).rejects.toThrow('unavailable');
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('throws when list summaries fails', async () => {
    mockList.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    await expect(cloudPlanRepository.summaries()).rejects.toThrow('unavailable');
  });

  it('rejects blank/manual creates before calling the API', async () => {
    await expect(async () => cloudPlanRepository.create('New plan')).rejects.toThrow(
      'only template or generated plans can be created',
    );
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('passes generated create metadata through to the API', async () => {
    mockCreate.mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        id: 'p1',
        ownerProfileId: 'u1',
        title: '60-min session · Jul 24',
        notes: '',
        items: [],
        createdAt: 't',
        updatedAt: 't',
      },
    });
    await cloudPlanRepository.create('60-min session · Jul 24', ['two-sum'], {
      origin: 'generated',
      generationParams: { budgetMinutes: 60, seed: 's' },
    });
    expect(mockCreate).toHaveBeenCalledWith('60-min session · Jul 24', ['two-sum'], {
      origin: 'generated',
      generationParams: { budgetMinutes: 60, seed: 's' },
    });
  });

  it('throws when create fails', async () => {
    mockCreate.mockResolvedValue({ ok: false, status: 500, error: 'failed' });
    await expect(async () =>
      cloudPlanRepository.create('Graphs', ['two-sum'], {
        origin: 'template',
        sourceTemplateId: 'graphs-deep-dive',
      }),
    ).rejects.toThrow();
  });

  it('returns null from update on failure', async () => {
    mockUpdate.mockResolvedValue({ ok: false, status: 500, error: 'failed' });
    expect(await cloudPlanRepository.update('p1', { completedItems: ['two-sum'] })).toBeNull();
  });

  it('identifies a deleted plan when update returns 404', async () => {
    mockUpdate.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    await expect(
      cloudPlanRepository.update('p1', { completedAdd: ['two-sum'] }),
    ).rejects.toBeInstanceOf(PlanNotFoundError);
  });

  it('forwards only completedItems on update', async () => {
    mockUpdate.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'p1',
        ownerProfileId: 'u1',
        title: 'Graphs',
        notes: '',
        items: [],
        createdAt: 't',
        updatedAt: 't',
      },
    });
    await cloudPlanRepository.update('p1', {
      title: 'hijack',
      notes: 'nope',
      itemIds: ['forged'],
      completedItems: ['two-sum'],
    });
    expect(mockUpdate).toHaveBeenCalledWith('p1', { completedItems: ['two-sum'] });
  });

  it('forwards a completion delta instead of the whole set', async () => {
    mockUpdate.mockResolvedValue({ ok: true, status: 200, data: null });
    await cloudPlanRepository.update('p1', { completedAdd: ['two-sum'] });
    expect(mockUpdate).toHaveBeenLastCalledWith('p1', {
      completedAdd: ['two-sum'],
      completedRemove: [],
    });
    // The API refuses both shapes at once; the delta is the one that is safe
    // to apply to a set this tab may not have seen.
    await cloudPlanRepository.update('p1', {
      title: 'hijack',
      completedItems: ['stale'],
      completedAdd: [],
      completedRemove: ['lru-cache'],
    });
    expect(mockUpdate).toHaveBeenLastCalledWith('p1', {
      completedAdd: [],
      completedRemove: ['lru-cache'],
    });
  });

  it('treats guest local ids as absence without calling the API', async () => {
    const localId = 'local-03355958-e0b1-4202-9d0d-3d1894d88a71';
    expect(await cloudPlanRepository.get(localId)).toBeNull();
    expect(await cloudPlanRepository.update(localId, { completedItems: [] })).toBeNull();
    expect(await cloudPlanRepository.delete(localId)).toBe(false);
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('reports delete failure', async () => {
    mockDelete.mockResolvedValue({ ok: false, status: 500, error: 'failed' });
    expect(await cloudPlanRepository.delete('p1')).toBe(false);
  });

  it('treats deleting a plan that is already gone as deleted', async () => {
    mockDelete.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    expect(await cloudPlanRepository.delete('p1')).toBe(true);
  });

  it('passes template create metadata through to the API', async () => {
    mockCreate.mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        id: 'p1',
        ownerProfileId: 'u1',
        title: 'Graphs Deep Dive',
        notes: '',
        items: [],
        createdAt: 't',
        updatedAt: 't',
      },
    });
    await cloudPlanRepository.create('Graphs Deep Dive', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'graphs-deep-dive',
    });
    expect(mockCreate).toHaveBeenCalledWith('Graphs Deep Dive', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'graphs-deep-dive',
    });
  });

  it('generates a session draft via the server and normalizes it', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        draft: {
          policyVersion: 'session-learned-rank-v1',
          seed: 's',
          budgetMinutes: 30,
          totalMinutes: 12,
          items: [
            {
              itemId: 'two-sum',
              categoryId: 'arrays',
              difficulty: 'Easy',
              estimatedMinutes: 12,
              reason: 'warmup',
            },
          ],
          categoryCoverage: [],
          warnings: ['underfilled'],
        },
      },
    });
    const result = await cloudPlanRepository.generate({ budgetMinutes: 30, seed: 's' });
    expect(mockFetch).toHaveBeenCalledWith('/api/prep-plans/generate', {
      method: 'POST',
      body: JSON.stringify({ budgetMinutes: 30, seed: 's' }),
    });
    expect(result?.draft.policyVersion).toBe('session-learned-rank-v1');
    expect(result?.draft.items).toHaveLength(1);
    expect(result?.draft.categoryCoverage).toEqual([{ categoryId: 'arrays', count: 1 }]);
  });

  it('returns null from generate when the server is unavailable', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    expect(await cloudPlanRepository.generate({ budgetMinutes: 30, seed: 's' })).toBeNull();
  });
});

describe('guestPlanRepository', () => {
  beforeEach(async () => {
    const { clearGuestPrepPlans } = await import('@/store/guestPersistence/prepPlansStore');
    clearGuestPrepPlans();
  });

  it('rejects blank/manual creates', async () => {
    await expect(guestPlanRepository.create('Local sprint', ['two-sum'])).rejects.toThrow(
      'only template or generated plans can be created',
    );
  });

  it('creates a generated guest session without a template id', async () => {
    const created = await guestPlanRepository.create('30-min session · Jul 24', ['two-sum'], {
      origin: 'generated',
      generationParams: { budgetMinutes: 30, seed: 'guest:d:0' },
    });
    expect(created.items.map((it) => it.itemId)).toEqual(['two-sum']);
    expect(created.title).toBe('30-min session · Jul 24');
    const { getGuestPrepPlan } = await import('@/store/guestPersistence/prepPlansStore');
    const stored = getGuestPrepPlan(created.id);
    expect(stored?.origin).toBe('generated');
    expect(stored?.generationParams).toEqual({ budgetMinutes: 30, seed: 'guest:d:0' });
  });

  it('archives and restores a guest plan on the device without touching progress', async () => {
    const created = await guestPlanRepository.create('Local sprint', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'graphs-deep-dive',
    });
    await guestPlanRepository.update(created.id, { completedAdd: ['two-sum'] });
    const before = (await guestPlanRepository.summaries())[0];

    expect(await guestPlanRepository.setArchived(created.id, true)).toBe(true);
    const archived = (await guestPlanRepository.summaries())[0];
    expect(archived?.archivedAt).toEqual(expect.any(String));
    expect(archived).toMatchObject({ completedCount: 1, updatedAt: before?.updatedAt });
    expect((await guestPlanRepository.get(created.id))?.archivedAt).toBe(archived?.archivedAt);
    expect(localStorage.getItem('linear-pad:guest-prep-plans')).toContain('archivedAt');

    // Re-archiving keeps the first archived time.
    expect(await guestPlanRepository.setArchived(created.id, true)).toBe(true);
    expect((await guestPlanRepository.summaries())[0]?.archivedAt).toBe(archived?.archivedAt);

    expect(await guestPlanRepository.setArchived(created.id, false)).toBe(true);
    const restored = (await guestPlanRepository.summaries())[0];
    expect(restored?.archivedAt).toBeUndefined();
    expect(restored).toMatchObject({ completedCount: 1 });
    expect(await guestPlanRepository.setArchived('local-missing', true)).toBe(false);
  });

  it('round-trips template create, get, completion update and delete', async () => {
    const created = await guestPlanRepository.create('Local sprint', ['two-sum', 'lru-cache'], {
      origin: 'template',
      sourceTemplateId: 'graphs-deep-dive',
    });
    expect(created.items.map((it) => it.itemId)).toEqual(['two-sum', 'lru-cache']);
    expect(created).toMatchObject({ origin: 'template', sourceTemplateId: 'graphs-deep-dive' });

    const fetched = await guestPlanRepository.get(created.id);
    expect(fetched?.title).toBe('Local sprint');
    expect(fetched).toMatchObject({ origin: 'template', sourceTemplateId: 'graphs-deep-dive' });

    expect(
      await guestPlanRepository.update(created.id, {
        title: 'hijack',
        itemIds: ['forged'],
      }),
    ).toBeNull();

    const updated = await guestPlanRepository.update(created.id, {
      completedItems: ['two-sum'],
    });
    expect(updated?.items.find((it) => it.itemId === 'two-sum')?.completed).toBe(true);
    expect(updated?.title).toBe('Local sprint');
    expect(updated).toMatchObject({ origin: 'template', sourceTemplateId: 'graphs-deep-dive' });

    // A delta lands on the stored plan, not on the caller's older copy.
    const afterDelta = await guestPlanRepository.update(created.id, {
      completedAdd: ['lru-cache'],
      completedRemove: [],
    });
    expect(afterDelta?.items.map((it) => it.completed)).toEqual([true, true]);
    const afterRemove = await guestPlanRepository.update(created.id, {
      completedAdd: ['lru-cache', 'not-in-plan'],
      completedRemove: ['lru-cache', 'never-done'],
    });
    expect(afterRemove?.items.map((it) => it.completed)).toEqual([true, true]);
    const undone = await guestPlanRepository.update(created.id, { completedRemove: ['lru-cache'] });
    expect(undone?.items.map((it) => it.completed)).toEqual([true, false]);
    // A deleted plan reads as gone, like the cloud's 404, so a queued save is
    // dropped instead of retried on every flush.
    expect(() =>
      guestPlanRepository.update('local-missing', { completedAdd: ['two-sum'] }),
    ).toThrow(PlanNotFoundError);
    expect(() =>
      guestPlanRepository.update('local-missing', { completedItems: ['two-sum'] }),
    ).toThrow(PlanNotFoundError);

    const summaries = await guestPlanRepository.summaries();
    expect(summaries.some((s) => s.id === created.id && s.completedCount === 1)).toBe(true);
    expect(summaries.find((summary) => summary.id === created.id)).toMatchObject({
      origin: 'template',
      sourceTemplateId: 'graphs-deep-dive',
      itemIds: ['two-sum', 'lru-cache'],
    });

    expect(await guestPlanRepository.delete(created.id)).toBe(true);
    expect(await guestPlanRepository.get(created.id)).toBeNull();
  });

  it('generates a deterministic session draft from the local stores', async () => {
    const first = await guestPlanRepository.generate({ budgetMinutes: 30, seed: 'guest:d:0' });
    const second = await guestPlanRepository.generate({ budgetMinutes: 30, seed: 'guest:d:0' });
    expect(first).not.toBeNull();
    // Local generation carries no server provenance echo.
    expect(first?.generationParams).toBeUndefined();
    expect(first?.draft.seed).toBe('guest:d:0');
    expect(first?.draft.budgetMinutes).toBe(30);
    expect(first?.draft.items.length).toBeGreaterThan(0);
    // Cold start (empty local stores) never schedules reviews or stretch picks.
    expect(
      first?.draft.items.every(
        (item) => item.reason !== 'overdue_review' && item.reason !== 'stretch',
      ),
    ).toBe(true);
    expect(second).toEqual(first);
    expect(vi.mocked(progressSnapshot)).toHaveBeenCalled();
    expect(vi.mocked(srsSnapshot)).toHaveBeenCalled();
  });

  it('honors a focus filter in local generation', async () => {
    const result = await guestPlanRepository.generate({
      budgetMinutes: 30,
      focusCategories: ['graphs'],
      seed: 'guest:d:0',
    });
    expect(result?.draft.items.length).toBeGreaterThan(0);
    expect(result?.draft.items.every((item) => item.categoryId === 'graphs')).toBe(true);
  });

  it('filters practice-blocked items from a guest session', async () => {
    const result = await guestPlanRepository.generate(
      { budgetMinutes: 30, seed: 'guest:d:0' },
      { isPracticeBlocked: (itemId) => itemId !== 'binary-search' },
    );
    expect(result?.draft.items.length).toBeGreaterThan(0);
    expect(result?.draft.items.every((item) => item.itemId === 'binary-search')).toBe(true);
  });
});

describe('generateLocalSession memorization gate', () => {
  const dueCards = {
    cards: {
      'binary-search': {
        problemId: 'binary-search',
        due: Date.now() - 1000,
        intervalDays: 1,
        reps: 3,
      },
    },
  };

  beforeEach(() => {
    resetMemorizationGateForTests();
    vi.mocked(srsSnapshot).mockReturnValue(dueCards as ReturnType<typeof srsSnapshot>);
  });

  it('fills review-driven slots when the entitlement is threaded in', () => {
    const draft = generateLocalSession(
      { budgetMinutes: 30, seed: 'guest:d:0' },
      { memorizationAllowed: true },
    );
    expect(draft.items.some((item) => item.reason === 'overdue_review')).toBe(true);
  });

  it('skips review-driven slots when explicitly not entitled', () => {
    const draft = generateLocalSession(
      { budgetMinutes: 30, seed: 'guest:d:0' },
      { memorizationAllowed: false },
    );
    expect(draft.items.length).toBeGreaterThan(0);
    expect(draft.items.every((item) => item.reason !== 'overdue_review')).toBe(true);
  });

  it('falls back to the imperative gate mirror when the caller threads nothing', () => {
    // Unset mirror fails closed.
    const locked = generateLocalSession({ budgetMinutes: 30, seed: 'guest:d:0' });
    expect(locked.items.every((item) => item.reason !== 'overdue_review')).toBe(true);

    setMemorizationAllowed(true);
    const unlocked = generateLocalSession({ budgetMinutes: 30, seed: 'guest:d:0' });
    expect(unlocked.items.some((item) => item.reason === 'overdue_review')).toBe(true);
  });
});

describe('temporaryPlanRepository', () => {
  it('supports a Free practice session without saving it or sharing it with another audience', async () => {
    const first = createTemporaryPlanRepository();
    const second = createTemporaryPlanRepository();
    const storedBefore = localStorage.getItem('linear-pad:guest-prep-plans');
    const plan = await first.create('Practice', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'free-practice',
    });

    expect((await first.get(plan.id))?.items).toHaveLength(1);
    expect(await first.update(plan.id, { completedAdd: ['two-sum'] })).toMatchObject({
      items: [{ itemId: 'two-sum', completed: true }],
    });
    expect(await second.get(plan.id)).toBeNull();
    expect(localStorage.getItem('linear-pad:guest-prep-plans')).toBe(storedBefore);
  });

  it('reports a missing temporary plan as gone and starts from carried plans', async () => {
    const carried = {
      id: 'local-carried',
      ownerProfileId: '',
      title: 'Free Practice',
      notes: '',
      items: [{ itemId: 'two-sum', position: 0, completed: true }],
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };
    const repo = createTemporaryPlanRepository([carried]);

    expect((await repo.get('local-carried'))?.items[0]?.completed).toBe(true);
    expect(() => repo.update('local-gone', { completedAdd: ['two-sum'] })).toThrow(
      PlanNotFoundError,
    );
  });

  it('archives and restores a temporary plan in memory', async () => {
    const repo = createTemporaryPlanRepository();
    const plan = await repo.create('Practice', ['two-sum'], {
      origin: 'template',
      sourceTemplateId: 'free-practice',
    });
    expect(await repo.setArchived(plan.id, true)).toBe(true);
    const [summary] = await repo.summaries();
    expect(summary?.archivedAt).toEqual(expect.any(String));
    expect((await repo.get(plan.id))?.items).toHaveLength(1);
    expect(await repo.setArchived(plan.id, false)).toBe(true);
    expect((await repo.summaries())[0]?.archivedAt).toBeUndefined();
    expect(await repo.setArchived('missing', true)).toBe(false);
  });
});
