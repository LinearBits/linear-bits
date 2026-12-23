import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { staticCatalog } from '@/content/staticCatalog';
import { FREE_PRACTICE_PLAN_SIZE } from '@/content/freePracticePlan';
import type { Catalog, Item } from '@/content';
import { PLAN_TEMPLATES } from './planTemplates';
import {
  FREE_PRACTICE_TEMPLATE_ID,
  fetchPlanTemplates,
  filterFreePracticeTemplateForFreeAccount,
  findPlanIdFromTemplate,
  isFreePracticeTemplate,
  requestFreePracticeStart,
  resolvableTemplateItemIds,
  resolveTemplateItems,
  takeFreePracticeStartRequest,
  templatesFromStatic,
  type PlanTemplateView,
} from './planTemplatesApi';
import {
  catalogAccessVerdict,
  type CatalogFreeSet,
  type CatalogLockViewer,
} from '@/content/catalogLock';
import type { PrepPlanSummary } from './prepPlansApi';
import { createGuestPrepPlan, clearGuestPrepPlans } from '@/store/guestPersistence';

/** A catalog whose getItem resolves only the ids listed in `available`. */
function stubCatalog(available: Record<string, Partial<Item>>): Pick<Catalog, 'getItem'> {
  return { getItem: (id) => (available[id] ? ({ id, ...available[id] } as Item) : undefined) };
}

vi.mock('@/platform', () => ({
  platformFetchResult: vi.fn(),
}));

import { platformFetchResult } from '@/platform';

const mockFetch = vi.mocked(platformFetchResult);

const apiRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'graphs-deep-dive',
  title: 'Graphs Deep Dive',
  tagline: 'BFS rings to Dijkstra.',
  icon: 'Network',
  accent: '#0ea5e9',
  targetMinutes: 240,
  sortOrder: 1,
  itemIds: ['a', 'b', 'c'],
  stats: { itemCount: 3, resolvedCount: 3, estimatedMinutes: 55, easy: 1, medium: 1, hard: 1 },
  ...overrides,
});

describe('fetchPlanTemplates', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('normalizes API rows into template views', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, data: { templates: [apiRow()] } });
    const templates = await fetchPlanTemplates();
    expect(mockFetch).toHaveBeenCalledWith('/api/prep-plans/templates');
    expect(templates).toEqual({
      ok: true,
      status: 200,
      data: [
        {
          id: 'graphs-deep-dive',
          title: 'Graphs Deep Dive',
          tagline: 'BFS rings to Dijkstra.',
          icon: 'Network',
          accent: '#0ea5e9',
          targetMinutes: 240,
          itemIds: ['a', 'b', 'c'],
          problemCount: 3,
          totalEstimatedMinutes: 55,
          difficulty: { Easy: 1, Medium: 1, Hard: 1 },
        },
      ],
    });
  });

  it('orders templates by sortOrder', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        templates: [apiRow({ id: 'second', sortOrder: 2 }), apiRow({ id: 'first', sortOrder: 1 })],
      },
    });
    const templates = await fetchPlanTemplates();
    expect(templates.ok && templates.data?.map((t) => t.id)).toEqual(['first', 'second']);
  });

  it('falls back to targetMinutes when stats carry no estimate', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        templates: [
          apiRow({
            stats: {
              itemCount: 3,
              resolvedCount: 3,
              estimatedMinutes: 0,
              easy: 1,
              medium: 1,
              hard: 1,
            },
          }),
        ],
      },
    });
    const templates = await fetchPlanTemplates();
    expect(templates.ok && templates.data?.[0]?.totalEstimatedMinutes).toBe(240);
  });

  it('returns ok:false when the API is unavailable or malformed', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    expect(await fetchPlanTemplates()).toEqual({ ok: false, status: 500, error: 'boom' });
    mockFetch.mockResolvedValue({ ok: true, status: 200, data: {} });
    expect(await fetchPlanTemplates()).toEqual({
      ok: false,
      status: 200,
      error: 'Malformed templates response',
    });
  });
});

describe('templatesFromStatic', () => {
  it('builds a view per static template with counts from the catalog', () => {
    const templates = templatesFromStatic(staticCatalog);
    expect(templates.map((t) => t.id)).toEqual(PLAN_TEMPLATES.map((t) => t.id));
    for (const view of templates) {
      const source = PLAN_TEMPLATES.find((template) => template.id === view.id)!;
      expect(view.itemIds, view.id).toEqual(source.itemIds);
      expect(view.itemIds, view.id).toHaveLength(view.problemCount);
      expect(view.totalEstimatedMinutes, view.id).toBeGreaterThan(0);
    }
    expect(templates.find(isFreePracticeTemplate)?.problemCount).toBe(FREE_PRACTICE_PLAN_SIZE);
    expect(templates.find((view) => view.id === 'hard-interview')?.problemCount).toBe(18);
  });

  it('keeps membership when the offline catalog cannot resolve Pro items', () => {
    const templates = templatesFromStatic({ getItem: () => undefined });
    for (const view of templates) {
      const source = PLAN_TEMPLATES.find((template) => template.id === view.id)!;
      expect(view.itemIds).toEqual(source.itemIds);
      expect(view.problemCount).toBe(source.itemIds.length);
      expect(view.totalEstimatedMinutes).toBe(source.targetMinutes ?? source.itemIds.length * 15);
      expect(view.difficulty).toEqual({ Easy: 0, Medium: 0, Hard: 0 });
    }
  });
});

describe('resolveTemplateItems', () => {
  const apiView: PlanTemplateView = {
    id: 'graphs',
    title: 'Graphs',
    tagline: 'BFS to Dijkstra.',
    icon: 'Network',
    accent: '#0ea5e9',
    itemIds: ['a', 'b', 'c'],
    problemCount: 3,
    totalEstimatedMinutes: 55,
    difficulty: { Easy: 1, Medium: 1, Hard: 1 },
  };

  it('preserves the server membership and stats against a Free-only catalog', () => {
    const resolved = resolveTemplateItems(
      apiView,
      stubCatalog({ a: { difficulty: 'Easy', estimatedMinutes: 10 }, b: { difficulty: 'Hard' } }),
    );
    expect(resolved.itemIds).toEqual(['a', 'b', 'c']);
    expect(resolved.problemCount).toBe(3);
    expect(resolved.difficulty).toEqual({ Easy: 1, Medium: 1, Hard: 1 });
    expect(resolved.totalEstimatedMinutes).toBe(55);
    expect(resolved.accent).toBe('#0ea5e9');
    expect(resolved.title).toBe('Graphs');
  });

  it('does not collapse a Pro template when the offline catalog resolves nothing', () => {
    const resolved = resolveTemplateItems(apiView, stubCatalog({}));
    expect(resolved).toEqual(apiView);
  });

  it('keeps a curated budget when its items resolve locally', () => {
    const resolved = resolveTemplateItems(
      { ...apiView, targetMinutes: 25 * 60, totalEstimatedMinutes: 25 * 60 },
      stubCatalog({ a: { difficulty: 'Easy', estimatedMinutes: 10 } }),
    );

    expect(resolved.totalEstimatedMinutes).toBe(25 * 60);
    expect(resolved.problemCount).toBe(3);
  });
});

describe('the free-set flag', () => {
  it('survives all three mappers — API, static seed, and the item resolver', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { templates: [apiRow({ id: 'free-practice', isFreeSet: true })] },
    });
    const fromApi = await fetchPlanTemplates();
    const apiView = fromApi.ok ? fromApi.data?.[0] : undefined;
    expect(apiView?.isFreeSet).toBe(true);

    // Re-resolving against the client catalog is the step a signed-in learner
    // always goes through; dropping the flag here would hide the hero card.
    expect(resolveTemplateItems(apiView!, stubCatalog({ a: {}, b: {} })).isFreeSet).toBe(true);

    const fromStatic = templatesFromStatic(staticCatalog).find(
      (view) => view.id === FREE_PRACTICE_TEMPLATE_ID,
    );
    expect(fromStatic?.isFreeSet).toBe(true);
  });

  it('leaves ordinary templates unflagged', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, data: { templates: [apiRow()] } });
    const fromApi = await fetchPlanTemplates();
    expect(fromApi.ok && fromApi.data?.[0]).not.toHaveProperty('isFreeSet');
    expect(
      templatesFromStatic(staticCatalog)
        .filter((view) => view.isFreeSet)
        .map((v) => v.id),
    ).toEqual([FREE_PRACTICE_TEMPLATE_ID]);
  });

  it('recognises the free template by flag or by seeded id', () => {
    expect(isFreePracticeTemplate({ id: 'anything', isFreeSet: true })).toBe(true);
    expect(isFreePracticeTemplate({ id: FREE_PRACTICE_TEMPLATE_ID })).toBe(true);
    expect(isFreePracticeTemplate({ id: 'graphs-deep-dive' })).toBe(false);
  });
});

describe('filterFreePracticeTemplateForFreeAccount', () => {
  const item = (
    id: string,
    kind: Item['kind'],
    difficulty: Item['difficulty'],
    estimatedMinutes?: number,
    unlock?: Item['unlock'],
  ): Item =>
    ({
      id,
      kind,
      difficulty,
      estimatedMinutes,
      unlock,
      courseId: 'course',
      topicId: 'topic',
    }) as Item;
  const open = item('open', 'problem', 'Easy', 8);
  const locked = item('locked', 'problem', 'Hard', 21);
  const proOnly = item('pro-only', 'problem', 'Medium', 13, { required_plan: 'pro' });
  const reading = item('reading', 'reading', undefined, 5);
  const items = [open, locked, proOnly, reading];
  const catalog = {
    items,
    topics: [{ id: 'topic', title: 'Topic', courseId: 'course', items }],
    getItem: (id: string) => items.find((candidate) => candidate.id === id),
  } as Catalog;
  const freeSet: CatalogFreeSet = {
    enabled: true,
    itemIds: ['open', 'pro-only'],
    guestTasteCount: 0,
    keepStarterProblems: false,
  };
  const view: PlanTemplateView = {
    id: FREE_PRACTICE_TEMPLATE_ID,
    title: 'Free Practice',
    tagline: 'Practice what is open.',
    icon: 'Sparkles',
    isFreeSet: true,
    itemIds: ['open', 'locked'],
    problemCount: 2,
    totalEstimatedMinutes: 29,
    difficulty: { Easy: 1, Medium: 0, Hard: 1 },
  };
  const verdictFor = (viewer: CatalogLockViewer) => (itemId: string) =>
    catalogAccessVerdict(catalog, itemId, viewer, 'static', freeSet);

  it('includes signed-in-Free problems and recomputes stats', () => {
    const filtered = filterFreePracticeTemplateForFreeAccount(view, catalog, freeSet);

    expect(filtered.itemIds).toEqual(['open']);
    expect(filtered.problemCount).toBe(1);
    expect(filtered.totalEstimatedMinutes).toBe(8);
    expect(filtered.difficulty).toEqual({ Easy: 1, Medium: 0, Hard: 0 });
  });

  it('leaves the whole published plan to a viewer who opens the Pro library', () => {
    expect(filterFreePracticeTemplateForFreeAccount(view, catalog, freeSet, true)).toBe(view);
  });

  it('keeps curated problems for an anonymous viewer', () => {
    const guestVerdict = verdictFor({ plan: 'free', isAnonymous: true });
    const filtered = filterFreePracticeTemplateForFreeAccount(
      { ...view, itemIds: ['open', 'locked', 'pro-only'] },
      catalog,
      freeSet,
    );

    expect(filtered.itemIds).toEqual(['open', 'pro-only']);
    expect(filtered.problemCount).toBe(2);
    expect(guestVerdict('open').locked).toBe(false);
  });

  it('retains formerly paid problems when the curated set includes them', () => {
    const filtered = filterFreePracticeTemplateForFreeAccount(
      { ...view, itemIds: ['open', 'locked', 'pro-only'] },
      catalog,
      freeSet,
    );

    expect(filtered.itemIds).toEqual(['open', 'pro-only']);
  });

  it('removes unknown ids and non-problem catalog items before access checks', () => {
    const filtered = filterFreePracticeTemplateForFreeAccount(
      { ...view, itemIds: ['missing', 'reading', 'open'] },
      catalog,
      freeSet,
    );

    expect(filtered.itemIds).toEqual(['open']);
    expect(filtered.problemCount).toBe(1);
  });

  it('leaves ordinary templates untouched', () => {
    const ordinary = { ...view, id: 'graphs-deep-dive', isFreeSet: false };
    expect(filterFreePracticeTemplateForFreeAccount(ordinary, catalog, freeSet)).toBe(ordinary);
  });
});

describe('findPlanIdFromTemplate', () => {
  const summary = (id: string, extra: Record<string, unknown> = {}): PrepPlanSummary =>
    ({
      id,
      title: 'Free Practice Plan',
      itemCount: 2,
      completedCount: 0,
      updatedAt: '2026-08-13T00:00:00Z',
      ...extra,
    }) as PrepPlanSummary;

  beforeEach(() => {
    clearGuestPrepPlans();
  });

  it('matches a cloud row on the source template id the server sends', () => {
    const plans = [
      summary('cloud-1', { sourceTemplateId: 'graphs-deep-dive' }),
      summary('cloud-2', { sourceTemplateId: FREE_PRACTICE_TEMPLATE_ID }),
    ];
    expect(findPlanIdFromTemplate(plans, FREE_PRACTICE_TEMPLATE_ID)).toBe('cloud-2');
  });

  it('reads a guest row from the local store, which drops the field from summaries', () => {
    const local = createGuestPrepPlan('Free Practice Plan', ['two-sum-sorted'], {
      sourceTemplateId: FREE_PRACTICE_TEMPLATE_ID,
    });
    expect(findPlanIdFromTemplate([summary(local.id)], FREE_PRACTICE_TEMPLATE_ID)).toBe(local.id);
  });

  it('matches a local-id row that carries the field itself (signed-in Free, page-session plans)', () => {
    const plans = [summary('local-temp-1', { sourceTemplateId: FREE_PRACTICE_TEMPLATE_ID })];
    expect(findPlanIdFromTemplate(plans, FREE_PRACTICE_TEMPLATE_ID)).toBe('local-temp-1');
  });

  it('returns null when the learner has no copy — the create path', () => {
    expect(findPlanIdFromTemplate([summary('cloud-1')], FREE_PRACTICE_TEMPLATE_ID)).toBeNull();
    // A same-titled plan from somewhere else is not a match: titles are not ids.
    expect(
      findPlanIdFromTemplate(
        [summary('cloud-1', { sourceTemplateId: 'big-tech-interview' })],
        FREE_PRACTICE_TEMPLATE_ID,
      ),
    ).toBeNull();
  });
});

describe('the free-practice start handshake', () => {
  it('is read-and-clear, so one request starts exactly one run', () => {
    const runtime = createTestRuntime();
    requestFreePracticeStart(runtime);
    expect(takeFreePracticeStartRequest(runtime)).toBe(true);
    expect(takeFreePracticeStartRequest(runtime)).toBe(false);
  });

  it('expires rather than firing on a later visit', () => {
    const runtime = createTestRuntime();
    requestFreePracticeStart(runtime);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    expect(takeFreePracticeStartRequest(runtime)).toBe(false);
    vi.mocked(Date.now).mockRestore();
  });
});

describe('resolvableTemplateItemIds', () => {
  it('keeps only ids the catalog can open, preserving order', () => {
    expect(resolvableTemplateItemIds(['a', 'x', 'b'], stubCatalog({ a: {}, b: {} }))).toEqual([
      'a',
      'b',
    ]);
  });

  it('returns an empty list when nothing resolves (the create-time bail signal)', () => {
    expect(resolvableTemplateItemIds(['x', 'y'], stubCatalog({ a: {} }))).toEqual([]);
  });
});
