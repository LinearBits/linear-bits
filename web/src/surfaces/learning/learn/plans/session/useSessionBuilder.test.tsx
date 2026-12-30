/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { SessionDraft } from '@linearbits/shared';
import type { PrepPlan } from '../data/prepPlansApi';

const authState = vi.hoisted(() => ({ userId: 'user-1', identityEpoch: 1 }));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    userId: authState.userId,
    isAnonymous: false,
    identityEpoch: authState.identityEpoch,
  }),
  // Reached through useIsPracticeBlocked, which the generator consults so a
  // session is never built from problems the viewer cannot run.
  useAuthOptional: () => ({ configured: true, isAnonymous: false, profile: { id: 'user-1' } }),
}));

const practiceBlocked = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useIsPracticeBlocked: () => (itemId: string) => practiceBlocked.ids.has(itemId),
}));

const memorizationState = vi.hoisted(() => ({ allowed: true, resolved: true }));
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => ({
    allowed: memorizationState.allowed,
    resolved: memorizationState.resolved,
  }),
}));

// A catalog whose getItem resolves every id by default; individual tests narrow
// it to exercise the "server drafted an item the client can't open" path.
const { catalogMock } = vi.hoisted(() => ({
  catalogMock: { getItem: vi.fn() },
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: catalogMock }),
}));

const mockRepo = {
  kind: 'cloud' as 'cloud' | 'guest',
  generate: vi.fn(),
  create: vi.fn(),
};

vi.mock('../PlanContext', () => ({
  usePlan: () => ({ repo: mockRepo }),
}));

vi.mock('../data/planRepository', () => ({
  generateLocalSession: vi.fn(),
}));

import { generateLocalSession } from '../data/planRepository';
import { sessionPlanTitle, sessionSeedDate, useSessionBuilder } from './useSessionBuilder';

const mockLocal = vi.mocked(generateLocalSession);

const draft: SessionDraft = {
  policyVersion: 'session-deterministic-v1',
  seed: 'user-1:2026-07-24:0',
  budgetMinutes: 30,
  totalMinutes: 30,
  items: [
    {
      itemId: 'two-sum',
      categoryId: 'arrays',
      difficulty: 'Easy',
      estimatedMinutes: 12,
      reason: 'warmup',
    },
    {
      itemId: 'lru-cache',
      categoryId: 'design',
      difficulty: 'Medium',
      estimatedMinutes: 18,
      reason: 'coverage',
    },
  ],
  categoryCoverage: [
    { categoryId: 'arrays', count: 1 },
    { categoryId: 'design', count: 1 },
  ],
  warnings: [],
};

const createdPlan: PrepPlan = {
  id: 'plan-1',
  ownerProfileId: 'user-1',
  title: 'session',
  notes: '',
  items: [{ itemId: 'two-sum', position: 0, completed: false }],
  createdAt: 't',
  updatedAt: 't',
};

describe('useSessionBuilder', () => {
  beforeEach(() => {
    authState.userId = 'user-1';
    authState.identityEpoch = 1;
    practiceBlocked.ids = new Set();
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    mockRepo.kind = 'cloud';
    mockRepo.generate.mockReset();
    mockRepo.create.mockReset();
    mockLocal.mockReset();
    catalogMock.getItem.mockReset();
    catalogMock.getItem.mockImplementation((id: string) => ({ id, title: id }));
  });

  it('generates an API draft on the first click with the default budget in Strict Mode', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    const { result } = renderHook(() => useSessionBuilder(), { reactStrictMode: true });
    expect(result.current.phase).toBe('idle');
    expect(result.current.budget).toBe(30);

    await act(() => result.current.generate());

    expect(result.current.phase).toBe('preview');
    expect(result.current.draft).toEqual(draft);
    expect(result.current.source).toBe('api');
    expect(mockLocal).not.toHaveBeenCalled();
    const params = mockRepo.generate.mock.calls[0]?.[0];
    expect(params.budgetMinutes).toBe(30);
    expect(params.seed).toBe(`user-1:${sessionSeedDate(new Date())}:0`);
    expect(params.focusCategories).toBeUndefined();
  });

  it('clears a prepared draft when the account session changes', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    const { result, rerender } = renderHook(() => useSessionBuilder());
    await act(() => result.current.generate());
    expect(result.current.phase).toBe('preview');

    act(() => result.current.setBudget(60));
    authState.userId = 'user-2';
    authState.identityEpoch += 1;
    act(() => rerender());

    expect(result.current.phase).toBe('idle');
    expect(result.current.draft).toBeNull();
    expect(result.current.budget).toBe(30);
    expect(result.current.focus).toEqual([]);
  });

  it('ignores a prior account generation that finishes after the switch', async () => {
    let finishGenerate!: (value: { draft: SessionDraft }) => void;
    mockRepo.generate.mockReturnValue(
      new Promise((resolve) => {
        finishGenerate = resolve;
      }),
    );
    const { result, rerender } = renderHook(() => useSessionBuilder());
    let generating!: Promise<void>;
    act(() => {
      generating = result.current.generate();
    });

    authState.userId = 'user-2';
    authState.identityEpoch += 1;
    act(() => rerender());
    await act(async () => {
      finishGenerate({ draft });
      await generating;
    });

    expect(result.current.phase).toBe('idle');
    expect(result.current.draft).toBeNull();
  });

  it('does not open a plan created for a previous account', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    let finishCreate!: (plan: PrepPlan) => void;
    mockRepo.create.mockReturnValue(
      new Promise((resolve) => {
        finishCreate = resolve;
      }),
    );
    const onStartRun = vi.fn();
    const { result, rerender } = renderHook(() => useSessionBuilder({ onStartRun }));
    await act(() => result.current.generate());
    let saving!: Promise<void>;
    act(() => {
      saving = result.current.startNow();
    });

    authState.userId = 'user-2';
    authState.identityEpoch += 1;
    act(() => rerender());
    await act(async () => {
      finishCreate(createdPlan);
      await saving;
    });

    expect(onStartRun).not.toHaveBeenCalled();
    expect(result.current.draft).toBeNull();
  });

  it('falls back to the client generator when the cloud API fails', async () => {
    mockRepo.generate.mockResolvedValue(null);
    mockLocal.mockReturnValue(draft);
    const { result } = renderHook(() => useSessionBuilder());

    await act(() => result.current.generate());

    expect(result.current.phase).toBe('preview');
    expect(result.current.source).toBe('local');
    expect(mockLocal).toHaveBeenCalledWith(
      expect.objectContaining({ budgetMinutes: 30 }),
      expect.objectContaining({ memorizationAllowed: true }),
    );
  });

  it('keeps review slots while memorization is unresolved (fail to current behavior)', async () => {
    // An account generating before identity resolves must not lose review
    // slots; the cloud generator re-derives entitlement server-side.
    memorizationState.allowed = false;
    memorizationState.resolved = false;
    mockRepo.generate.mockResolvedValue(null);
    mockLocal.mockReturnValue(draft);
    const { result } = renderHook(() => useSessionBuilder());

    await act(() => result.current.generate());

    expect(mockLocal).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ memorizationAllowed: true }),
    );
  });

  it('drops review slots once memorization resolves to not-entitled', async () => {
    memorizationState.allowed = false;
    memorizationState.resolved = true;
    mockRepo.generate.mockResolvedValue(null);
    mockLocal.mockReturnValue(draft);
    const { result } = renderHook(() => useSessionBuilder());

    await act(() => result.current.generate());

    expect(mockLocal).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ memorizationAllowed: false }),
    );
  });

  it('hands the client generator a practice filter so it cannot build an unrunnable session', async () => {
    mockRepo.generate.mockResolvedValue(null);
    mockLocal.mockReturnValue(draft);
    practiceBlocked.ids = new Set(['lru-cache']);
    const { result } = renderHook(() => useSessionBuilder());

    await act(() => result.current.generate());

    const opts = mockLocal.mock.calls[0]?.[1];
    expect(opts?.isPracticeBlocked?.('lru-cache')).toBe(true);
    expect(opts?.isPracticeBlocked?.('two-sum')).toBe(false);
  });

  it('threads the practice filter into the guest repo local generator', async () => {
    mockRepo.kind = 'guest';
    mockRepo.generate.mockResolvedValue({ draft });
    practiceBlocked.ids = new Set(['lru-cache']);
    const { result } = renderHook(() => useSessionBuilder());

    await act(() => result.current.generate());

    expect(result.current.source).toBe('local');
    expect(mockLocal).not.toHaveBeenCalled();
    const opts = mockRepo.generate.mock.calls[0]?.[1];
    expect(opts?.isPracticeBlocked?.('lru-cache')).toBe(true);
    expect(opts?.isPracticeBlocked?.('two-sum')).toBe(false);
  });

  it('errors when both the API and the local generator fail', async () => {
    mockRepo.generate.mockRejectedValue(new Error('offline'));
    mockLocal.mockImplementation(() => {
      throw new Error('no catalog');
    });
    const { result } = renderHook(() => useSessionBuilder());

    await act(() => result.current.generate());

    expect(result.current.phase).toBe('error');
    expect(result.current.error).toMatch(/couldn’t build/i);
  });

  it('bumps the regen counter (new seed) on shuffle and threads focus', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    const { result } = renderHook(() => useSessionBuilder());

    act(() => result.current.toggleFocus('arrays'));
    await act(() => result.current.generate());
    await act(() => result.current.regenerate());

    const stamp = sessionSeedDate(new Date());
    expect(mockRepo.generate.mock.calls.map((call) => call[0].seed)).toEqual([
      `user-1:${stamp}:0`,
      `user-1:${stamp}:1`,
    ]);
    expect(mockRepo.generate.mock.calls[1]?.[0].focusCategories).toEqual(['arrays']);
  });

  it('startNow persists the draft with generated-origin metadata and fires onStartRun', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    mockRepo.create.mockResolvedValue(createdPlan);
    const onStartRun = vi.fn();
    const { result } = renderHook(() => useSessionBuilder({ onStartRun }));

    await act(() => result.current.generate());
    await act(() => result.current.startNow());

    expect(mockRepo.create).toHaveBeenCalledWith(
      sessionPlanTitle(30, new Date()),
      ['two-sum', 'lru-cache'],
      expect.objectContaining({
        origin: 'generated',
        generationParams: expect.objectContaining({ budgetMinutes: 30 }),
      }),
    );
    expect(onStartRun).toHaveBeenCalledWith(createdPlan);
    expect(result.current.phase).toBe('preview');
  });

  it('saveAsPlan fires onPlanCreated; an empty draft never creates a plan', async () => {
    mockRepo.generate.mockResolvedValue({ draft: { ...draft, items: [], categoryCoverage: [] } });
    mockRepo.create.mockResolvedValue(createdPlan);
    const onPlanCreated = vi.fn();
    const { result } = renderHook(() => useSessionBuilder({ onPlanCreated }));

    await act(() => result.current.generate());
    await act(() => result.current.saveAsPlan());
    expect(mockRepo.create).not.toHaveBeenCalled();
    expect(onPlanCreated).not.toHaveBeenCalled();

    mockRepo.generate.mockResolvedValue({ draft });
    await act(() => result.current.regenerate());
    await act(() => result.current.saveAsPlan());
    expect(onPlanCreated).toHaveBeenCalledWith(createdPlan);
  });

  it('clamps the budget to [15, 120] and resets back to the form keeping selections', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    const { result } = renderHook(() => useSessionBuilder());

    act(() => result.current.setBudget(200));
    expect(result.current.budget).toBe(120);
    act(() => result.current.setBudget(3));
    expect(result.current.budget).toBe(15);

    act(() => result.current.toggleFocus('graphs'));
    await act(() => result.current.generate());
    act(() => result.current.reset());

    expect(result.current.phase).toBe('idle');
    expect(result.current.draft).toBeNull();
    expect(result.current.budget).toBe(15);
    expect(result.current.focus).toEqual(['graphs']);
  });

  it('creates exactly one plan when Start now is double-clicked during a slow delivery', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    mockRepo.create.mockResolvedValue(createdPlan);
    // Delivery (page navigation) hangs until we release it.
    let releaseDeliver: () => void = () => {};
    const deliver = new Promise<void>((resolve) => {
      releaseDeliver = resolve;
    });
    const onStartRun = vi.fn().mockReturnValue(deliver);
    const { result } = renderHook(() => useSessionBuilder({ onStartRun }));

    await act(() => result.current.generate());

    // First click: create resolves, then delivery hangs — phase stays 'saving'.
    let firstClick: Promise<void> = Promise.resolve();
    await act(async () => {
      firstClick = result.current.startNow();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.phase).toBe('saving');
    expect(mockRepo.create).toHaveBeenCalledTimes(1);

    // Second click while the first delivery is still in flight — must reuse.
    let secondClick: Promise<void> = Promise.resolve();
    await act(async () => {
      secondClick = result.current.startNow();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockRepo.create).toHaveBeenCalledTimes(1);
    expect(onStartRun).toHaveBeenCalledTimes(1);

    releaseDeliver();
    await act(async () => {
      await Promise.all([firstClick, secondClick]);
    });
    expect(mockRepo.create).toHaveBeenCalledTimes(1);
    expect(onStartRun).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('preview');
    expect(onStartRun).toHaveBeenCalledWith(createdPlan);
  });

  it('keeps the draft in preview on save failure and retries the save, not a regenerate', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    mockRepo.create.mockRejectedValueOnce(new Error('save failed')).mockResolvedValue(createdPlan);
    const onPlanCreated = vi.fn();
    const { result } = renderHook(() => useSessionBuilder({ onPlanCreated }));

    await act(() => result.current.generate());
    await act(() => result.current.saveAsPlan());

    // Save failed → stay in preview with the draft and a save-kind error.
    expect(result.current.phase).toBe('preview');
    expect(result.current.errorKind).toBe('save');
    expect(result.current.error).toMatch(/save/i);
    expect(result.current.draft).toEqual(draft);
    expect(onPlanCreated).not.toHaveBeenCalled();

    // Retrying re-attempts the save (create) without a regenerate.
    mockRepo.generate.mockClear();
    await act(() => result.current.saveAsPlan());
    expect(mockRepo.generate).not.toHaveBeenCalled();
    expect(mockRepo.create).toHaveBeenCalledTimes(2);
    expect(onPlanCreated).toHaveBeenCalledWith(createdPlan);
    expect(result.current.errorKind).toBeNull();
  });

  it('records the server provenance echo on create, falling back to request params locally', async () => {
    const echo = {
      budgetMinutes: 30,
      seed: 'srv',
      generatedAt: '2026-07-24T10:00:00Z',
      policyVersion: 'session-learned-rank-v1',
    };
    mockRepo.generate.mockResolvedValue({ draft, generationParams: echo });
    mockRepo.create.mockResolvedValue(createdPlan);
    const { result } = renderHook(() => useSessionBuilder({ onStartRun: vi.fn() }));

    await act(() => result.current.generate());
    await act(() => result.current.startNow());
    expect(mockRepo.create).toHaveBeenLastCalledWith(
      sessionPlanTitle(30, new Date()),
      ['two-sum', 'lru-cache'],
      {
        origin: 'generated',
        generationParams: echo,
      },
    );

    // A draft with no server echo (local/offline) records the request params.
    mockRepo.create.mockClear();
    mockRepo.generate.mockResolvedValue({ draft });
    await act(() => result.current.regenerate());
    await act(() => result.current.startNow());
    const params = mockRepo.create.mock.calls[0]?.[2]?.generationParams;
    expect(params?.generatedAt).toBeUndefined();
    expect(params?.budgetMinutes).toBe(30);
    expect(params?.seed).toBe(`user-1:${sessionSeedDate(new Date())}:1`);
  });

  it('refuses to save when any draft problem is missing from the catalog', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    mockRepo.create.mockResolvedValue(createdPlan);
    catalogMock.getItem.mockImplementation((id: string) =>
      id === 'two-sum' ? { id, title: id } : undefined,
    );
    const onStartRun = vi.fn();
    const { result } = renderHook(() => useSessionBuilder({ onStartRun }));

    await act(() => result.current.generate());
    await act(() => result.current.startNow());
    expect(mockRepo.create).not.toHaveBeenCalled();
    expect(onStartRun).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('preview');
    expect(result.current.errorKind).toBe('save');
    expect(result.current.error).toMatch(/lru-cache/);
  });

  it('retries opening a plan that was saved when the first open failed', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    mockRepo.create.mockResolvedValue(createdPlan);
    let finishRetry: () => void = () => {};
    const retry = new Promise<void>((resolve) => {
      finishRetry = resolve;
    });
    const onStartRun = vi
      .fn()
      .mockRejectedValueOnce(new Error('navigate failed'))
      .mockReturnValueOnce(retry);
    const { result } = renderHook(() => useSessionBuilder({ onStartRun }));

    await act(() => result.current.generate());
    await act(() => result.current.startNow());
    expect(mockRepo.create).toHaveBeenCalledTimes(1);
    expect(result.current.error).toMatch(/couldn’t be opened/i);
    expect(result.current.error).not.toMatch(/couldn’t save/i);

    let retryClick: Promise<void> = Promise.resolve();
    await act(async () => {
      retryClick = result.current.startNow();
      await Promise.resolve();
    });
    expect(result.current.phase).toBe('saving');
    let repeatedClick: Promise<void> = Promise.resolve();
    await act(async () => {
      repeatedClick = result.current.startNow();
      await Promise.resolve();
    });
    expect(mockRepo.create).toHaveBeenCalledTimes(1);
    expect(onStartRun).toHaveBeenCalledTimes(2);
    finishRetry();
    await act(async () => {
      await Promise.all([retryClick, repeatedClick]);
    });
    expect(result.current.error).toBeNull();
  });
  it('drops the draft when the account changes under it', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    const { result, rerender } = renderHook(() => useSessionBuilder());
    await act(() => result.current.generate());
    expect(result.current.phase).toBe('preview');

    authState.userId = 'user-2';
    rerender();

    expect(result.current.phase).toBe('idle');
    expect(result.current.draft).toBeNull();
  });

  it('does not hand a plan created for the previous account to the new one', async () => {
    mockRepo.generate.mockResolvedValue({ draft });
    let resolveCreate: (plan: PrepPlan) => void = () => {};
    mockRepo.create.mockReturnValue(
      new Promise<PrepPlan>((resolve) => {
        resolveCreate = resolve;
      }),
    );
    const onStartRun = vi.fn();
    const { result, rerender } = renderHook(() => useSessionBuilder({ onStartRun }));
    await act(() => result.current.generate());

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.startNow();
    });
    authState.userId = 'user-2';
    rerender();
    await act(async () => {
      resolveCreate(createdPlan);
      await pending;
    });

    expect(onStartRun).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('idle');
  });
});
