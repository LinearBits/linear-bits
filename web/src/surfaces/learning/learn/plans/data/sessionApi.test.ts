import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionCandidate, SessionDraft } from '@linearbits/shared';
import {
  generateSessionApi,
  sessionParamsEcho,
  sessionPoolFromCatalog,
  sessionSignalsFromLocal,
  toSessionDraft,
} from './sessionApi';

vi.mock('@/platform', () => ({
  platformFetchResult: vi.fn(),
}));

import { platformFetchResult } from '@/platform';

const mockFetch = vi.mocked(platformFetchResult);

const clientDraft: SessionDraft = {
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

describe('toSessionDraft', () => {
  it('passes a client-generated draft through unchanged', () => {
    expect(toSessionDraft(clientDraft)).toEqual(clientDraft);
  });

  it('unwraps a server `{ draft }` envelope', () => {
    expect(toSessionDraft({ draft: clientDraft })).toEqual(clientDraft);
  });

  it('fills defaults for missing difficulty, minutes, reason and totals', () => {
    const draft = toSessionDraft({
      budgetMinutes: 45,
      items: [
        { itemId: 'a', categoryId: 'arrays' },
        { itemId: 'b', categoryId: 'arrays', difficulty: 'Hard', reason: 'nonsense' },
      ],
      warnings: ['underfilled', 'not_a_warning'],
    });
    expect(draft).toEqual({
      policyVersion: 'session-deterministic-v1',
      seed: '',
      budgetMinutes: 45,
      totalMinutes: 18 + 25,
      items: [
        {
          itemId: 'a',
          categoryId: 'arrays',
          difficulty: 'Medium',
          estimatedMinutes: 18,
          reason: 'coverage',
        },
        {
          itemId: 'b',
          categoryId: 'arrays',
          difficulty: 'Hard',
          estimatedMinutes: 25,
          reason: 'coverage',
        },
      ],
      categoryCoverage: [{ categoryId: 'arrays', count: 2 }],
      warnings: ['underfilled'],
    });
  });

  it('recomputes category coverage in first-appearance order', () => {
    const draft = toSessionDraft({
      ...clientDraft,
      categoryCoverage: [{ categoryId: 'bogus', count: 99 }],
    });
    expect(draft?.categoryCoverage).toEqual([
      { categoryId: 'arrays', count: 1 },
      { categoryId: 'design', count: 1 },
    ]);
  });

  it('keeps the learned policy version when the server used ml ranking', () => {
    const draft = toSessionDraft({ ...clientDraft, policyVersion: 'session-learned-rank-v1' });
    expect(draft?.policyVersion).toBe('session-learned-rank-v1');
  });

  it('rejects malformed input', () => {
    expect(toSessionDraft(null)).toBeNull();
    expect(toSessionDraft('nope')).toBeNull();
    expect(toSessionDraft({ items: [] })).toBeNull(); // no budget
    expect(toSessionDraft({ budgetMinutes: 30 })).toBeNull(); // no items
    expect(toSessionDraft({ budgetMinutes: 30, items: [{ categoryId: 'arrays' }] })).toBeNull();
  });
});

describe('generateSessionApi', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('POSTs the params and normalizes the response', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, data: { draft: clientDraft } });
    const params = {
      budgetMinutes: 30,
      focusCategories: ['arrays'],
      seed: 'user-1:2026-07-24:0',
    };
    const result = await generateSessionApi(params);
    expect(mockFetch).toHaveBeenCalledWith('/api/prep-plans/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    expect(result).toEqual({ ok: true, status: 200, data: { draft: clientDraft } });
  });

  it('surfaces the server generationParams provenance echo alongside the draft', async () => {
    const echo = {
      budgetMinutes: 30,
      seed: 'user-1:2026-07-24:0',
      focusCategories: ['arrays'],
      generatedAt: '2026-07-24T10:00:00Z',
      policyVersion: 'session-learned-rank-v1',
    };
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { draft: clientDraft, generationParams: echo },
    });
    const result = await generateSessionApi({ budgetMinutes: 30, seed: 'user-1:2026-07-24:0' });
    expect(result.ok && result.data?.draft).toEqual(clientDraft);
    expect(result.ok && result.data?.generationParams).toEqual(echo);
  });

  it('omits generationParams when the echo is absent or missing its request fields', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, data: { draft: clientDraft } });
    expect(await generateSessionApi({ budgetMinutes: 30, seed: 's' })).toEqual({
      ok: true,
      status: 200,
      data: { draft: clientDraft },
    });
    // A partial echo (no seed) is not usable — fall back to no echo.
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { draft: clientDraft, generationParams: { budgetMinutes: 30 } },
    });
    const result = await generateSessionApi({ budgetMinutes: 30, seed: 's' });
    expect(result.ok && result.data?.generationParams).toBeUndefined();
  });

  it('returns ok:false when the API is unavailable or malformed', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    expect(await generateSessionApi({ budgetMinutes: 30, seed: 's' })).toEqual({
      ok: false,
      status: 500,
      error: 'boom',
    });
    mockFetch.mockResolvedValue({ ok: true, status: 200, data: { nope: true } });
    expect(await generateSessionApi({ budgetMinutes: 30, seed: 's' })).toEqual({
      ok: false,
      status: 200,
      error: 'Malformed session draft',
    });
  });
});

describe('sessionParamsEcho', () => {
  it('reads a full provenance echo from the response envelope', () => {
    expect(
      sessionParamsEcho({
        draft: clientDraft,
        generationParams: {
          budgetMinutes: 45,
          seed: 's',
          focusCategories: ['arrays', 7, 'design'],
          generatedAt: '2026-07-24T10:00:00Z',
          policyVersion: 'session-learned-rank-v1',
          includeMastered: true,
        },
      }),
    ).toEqual({
      budgetMinutes: 45,
      seed: 's',
      focusCategories: ['arrays', 'design'],
      generatedAt: '2026-07-24T10:00:00Z',
      policyVersion: 'session-learned-rank-v1',
      includeMastered: true,
    });
  });

  it('returns undefined when the echo is missing, malformed, or lacks request fields', () => {
    expect(sessionParamsEcho(null)).toBeUndefined();
    expect(sessionParamsEcho({ draft: clientDraft })).toBeUndefined();
    expect(sessionParamsEcho({ generationParams: { seed: 's' } })).toBeUndefined();
    expect(sessionParamsEcho({ generationParams: { budgetMinutes: 30 } })).toBeUndefined();
  });
});

describe('sessionPoolFromCatalog', () => {
  const item = (overrides: Record<string, unknown>) => ({
    id: 'x',
    kind: 'problem',
    pluginId: 'plugin-x',
    courseId: 'arrays',
    skillIds: ['arrays'],
    ...overrides,
  });

  it('keeps drillable problems only and maps categories through the grouping', () => {
    const catalog = {
      items: [
        item({ id: 'a', courseId: 'prep-arrays', difficulty: 'Easy', estimatedMinutes: 10 }),
        item({ id: 'reading', kind: 'reading', pluginId: undefined }),
        item({ id: 'no-plugin', pluginId: undefined }),
        item({ id: 'b', courseId: 'graphs' }),
      ],
    };
    const prereqs = new Map([['b', ['a']]]);
    // Structural cast: the pool builder only touches the fields stubbed above.
    const pool = sessionPoolFromCatalog(catalog as never, prereqs);
    expect(pool).toEqual<SessionCandidate[]>([
      {
        itemId: 'a',
        categoryId: 'arrays',
        difficulty: 'Easy',
        estimatedMinutes: 10,
        skillIds: ['arrays'],
        prereqItemIds: [],
        sortOrder: 0,
      },
      {
        itemId: 'b',
        categoryId: 'graphs',
        skillIds: ['arrays'],
        prereqItemIds: ['a'],
        sortOrder: 1,
      },
    ]);
  });
});

describe('sessionSignalsFromLocal', () => {
  const pool: SessionCandidate[] = [
    {
      itemId: 'a',
      categoryId: 'arrays',
      skillIds: ['arrays', 'two-pointers'],
      prereqItemIds: [],
      sortOrder: 0,
    },
    {
      itemId: 'b',
      categoryId: 'arrays',
      skillIds: ['arrays'],
      prereqItemIds: [],
      sortOrder: 1,
    },
  ];

  it('aggregates per-skill accuracy with the floor(x+0.5) rounding rule', () => {
    const signals = sessionSignalsFromLocal(
      pool,
      {
        a: { attempts: 3, correct: 2, streak: 0, mastered: false, lastAttemptAt: 1000 },
        b: { attempts: 1, correct: 0, streak: 1, mastered: false },
      },
      ['a'],
    );
    // arrays: (2+0)/(3+1) = 50; two-pointers: 2/3 → floor(66.67 + 0.5) = 67
    expect(signals.masteryBySkill).toEqual({ arrays: 50, 'two-pointers': 67 });
    expect(signals.dueReviewItemIds).toEqual(['a']);
    expect(signals.progressByItem).toEqual({
      a: { attempts: 3, mastered: false, lastAttemptAt: 1000, lastCorrect: false },
      b: { attempts: 1, mastered: false, lastCorrect: true },
    });
  });

  it('keeps mastered items visible and skips untouched stats', () => {
    const signals = sessionSignalsFromLocal(
      pool,
      {
        a: { attempts: 0, correct: 0, mastered: true },
        b: { attempts: 0, correct: 0, mastered: false },
      },
      [],
    );
    expect(signals.progressByItem).toEqual({
      a: { attempts: 0, mastered: true, lastCorrect: false },
    });
    expect(signals.masteryBySkill).toEqual({});
  });
});
