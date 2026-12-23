import { afterEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { Catalog } from './catalog';
import type { Item, Topic } from './types';
import {
  ACCESS_RANK_FREE,
  ACCESS_RANK_PRO,
  FREE_PROBLEMS_PER_TOPIC,
  NO_FREE_SET,
  accessRankComparator,
  catalogAccessVerdict,
  catalogFreeSetGeneration,
  catalogLockVerdict,
  isHardPlanWall,
  curatedFreeRank,
  getCatalogFreeSet,
  hasAuthoredProblemPaywall,
  hasFreeRules,
  isFreeSetPracticeMember,
  isProOnlyProblem,
  isPositionallyPremium,
  isRuleFree,
  itemAccessRank,
  setCatalogFreeSet,
  unlockHintForVerdict,
  type CatalogFreeSet,
  type CatalogLockViewer,
} from './catalogLock';

function item(id: string, kind: Item['kind'], topicId: string, pluginId?: string): Item {
  return {
    id,
    kind,
    ...(pluginId ? { pluginId } : {}),
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'c1',
    topicId,
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: 'v1',
  };
}

function fixtureCatalog(topics: Topic[]): Catalog {
  const items = topics.flatMap((t) => t.items);
  const byId = new Map(items.map((i) => [i.id, i]));
  return {
    courses: [],
    topics,
    items,
    requiredItems: items,
    firstItemId: items[0]?.id ?? '',
    getItem: (id) => byId.get(id),
    getTopic: (id) => topics.find((t) => t.id === id),
    getCourse: () => undefined,
    breadcrumb: () => ({}),
    adjacent: () => ({ total: 0 }),
    curriculumAdjacent: () => ({ total: 0 }),
  };
}

function topic(id: string, items: Item[]): Topic {
  return { id, title: id, courseId: 'c1', items };
}

describe('FREE_PROBLEMS_PER_TOPIC', () => {
  it('stays in lockstep with the Go paywall mirror', () => {
    // Mirrored in backend/internal/domains/learning/content/
    // paywall_positional.go:12 — drift between the two silently changes which
    // problems guests can open.
    expect(FREE_PROBLEMS_PER_TOPIC).toBe(1);
  });
});

describe('isPositionallyPremium', () => {
  const t1 = topic('t1', [
    item('r1', 'reading', 't1'),
    item('p1', 'problem', 't1', 'plug-1'),
    item('p2', 'problem', 't1', 'plug-2'),
    item('p3', 'problem', 't1', 'plug-3'),
    item('r2', 'reading', 't1'),
    item('p4', 'problem', 't1', 'plug-4'),
    item('p5', 'problem', 't1', 'plug-5'),
    item('p6', 'problem', 't1', 'plug-6'),
    item('z1', 'quiz', 't1'),
  ]);

  it(`frees the first ${FREE_PROBLEMS_PER_TOPIC} problems per topic and locks the rest`, () => {
    const cat = fixtureCatalog([t1]);
    expect(isPositionallyPremium(cat, 'p1')).toBe(false);
    for (const id of ['p2', 'p3', 'p4', 'p5', 'p6']) {
      expect(isPositionallyPremium(cat, id), id).toBe(true);
    }
  });

  it('never position-locks readings or quizzes', () => {
    const cat = fixtureCatalog([t1]);
    expect(isPositionallyPremium(cat, 'r1')).toBe(false);
    expect(isPositionallyPremium(cat, 'r2')).toBe(false);
    expect(isPositionallyPremium(cat, 'z1')).toBe(false);
  });

  it('ignores unknown / unplaced items', () => {
    const cat = fixtureCatalog([t1]);
    expect(isPositionallyPremium(cat, 'nope')).toBe(false);
  });

  it('frees a multi-placement problem when any placement is free-rank', () => {
    const bank = topic('bank', [
      item('b0', 'problem', 'bank', 'plug-b0'),
      item('b1', 'problem', 'bank', 'plug-b1'),
      item('b2', 'problem', 'bank', 'plug-b2'),
      item('b3', 'problem', 'bank', 'plug-b3'),
      item('b4', 'problem', 'bank', 'plug-b4'),
      // Same plugin as p1 (rank 0 in t1): the reference-bank card stays free.
      item('b5', 'problem', 'bank', 'plug-1'),
      // Single-placement past the allotment: positionally premium.
      item('b6', 'problem', 'bank', 'plug-b6'),
    ]);
    const cat = fixtureCatalog([t1, bank]);
    expect(isPositionallyPremium(cat, 'b0')).toBe(false);
    expect(isPositionallyPremium(cat, 'b1')).toBe(true);
    expect(isPositionallyPremium(cat, 'b5')).toBe(false);
    expect(isPositionallyPremium(cat, 'b6')).toBe(true);
  });
});

describe('catalogLockVerdict', () => {
  const guest: CatalogLockViewer = { plan: 'free', isAnonymous: true };
  const open = { locked: false, read: true, practice: true };
  const snapshots: Partial<Item>[] = [
    {},
    { locked: true },
    { locked: true, unlock: { min_plan: 'pro' } },
    { locked: true, unlock: { required_plan: 'pro', access: 'read' } },
    { unlock: { min_plan: 'free', requires_auth: true } },
  ];

  // The local mirror rules (curated set, positional floor) are guest rules: a
  // signed-in account is not subject to them, whatever the plan and whatever
  // the source, so an item the server has not spoken about is open.
  it.each(['free', 'starter', 'pro'])(
    'opens every problem the server has not priced for signed-in %s accounts',
    (plan) => {
      for (const snapshot of snapshots.filter((s) => !s.locked)) {
        const problems = [
          item('first', 'problem', 't1'),
          { ...item('deep', 'problem', 't1'), ...snapshot },
        ];
        const catalog = fixtureCatalog([topic('t1', problems)]);
        for (const source of ['static', 'api'] as const) {
          for (const free of [
            NO_FREE_SET,
            { enabled: true, itemIds: ['first'], guestTasteCount: 1, keepStarterProblems: false },
          ]) {
            expect(
              catalogAccessVerdict(catalog, 'deep', { plan, isAnonymous: false }, source, free),
            ).toEqual(open);
          }
        }
      }
    },
  );

  // Since the token economy the server serves a free member a priced problem at
  // the read tier. The client must say so — with 'plan', which the wallet turns
  // into the token ask — rather than open the problem and then meet a stripped
  // body: that is how every member was told "the content service is
  // unreachable" on 357 problems while never being offered a token.
  it('keeps the server’s read tier for a signed-in free account, and opens it for paid plans', () => {
    const catalog = fixtureCatalog([
      topic('t1', [
        {
          ...item('priced', 'problem', 't1'),
          locked: true,
          unlock: { min_plan: 'free', access: 'read', required_entitlement: 'premium_content' },
        },
      ]),
    ]);
    expect(
      catalogAccessVerdict(catalog, 'priced', { plan: 'free', isAnonymous: false }, 'api'),
    ).toEqual({ locked: true, read: true, practice: false, reason: 'plan' });
    // The same hint carries requires_auth for a guest, whose ask is the account.
    const guestCatalog = fixtureCatalog([
      topic('t1', [
        {
          ...item('priced', 'problem', 't1'),
          locked: true,
          unlock: { min_plan: 'free', access: 'read', requires_auth: true },
        },
      ]),
    ]);
    expect(catalogAccessVerdict(guestCatalog, 'priced', guest, 'api')).toEqual({
      locked: true,
      read: true,
      practice: false,
      reason: 'sign-in',
    });
    // Pro outranks every read-tier hint here. Starter is unlimited too, but that
    // is the wallet's word (`unlimited` on the token state), which
    // useCatalogItemAccess reads; the verdict alone only knows plan rank.
    expect(
      catalogAccessVerdict(catalog, 'priced', { plan: 'pro', isAnonymous: false }, 'api'),
    ).toEqual(open);
  });

  it('never asks a signed-in account to sign in', () => {
    for (const snapshot of snapshots.slice(1)) {
      const catalog = fixtureCatalog([
        topic('t1', [{ ...item('deep', 'problem', 't1'), ...snapshot }]),
      ]);
      const verdict = catalogAccessVerdict(
        catalog,
        'deep',
        { plan: 'free', isAnonymous: false },
        'api',
      );
      if (verdict.locked) expect(verdict.reason).toBe('plan');
    }
  });

  it('opens every static published problem to a guest', () => {
    const catalog = fixtureCatalog([
      topic('t1', [item('first', 'problem', 't1'), item('deep', 'problem', 't1')]),
    ]);
    expect(catalogAccessVerdict(catalog, 'first', guest, 'static')).toEqual(open);
    expect(catalogAccessVerdict(catalog, 'deep', guest, 'static')).toEqual(open);
    expect(catalogAccessVerdict(catalog, 'deep', guest, 'api')).toEqual(open);
  });

  it('keeps an explicit Pro problem locked for Free and Starter', () => {
    const pro: Item = {
      ...item('placed-pro', 'problem', 't1', 'merge-sort'),
      accessTier: 'pro',
      locked: true,
      unlock: { min_plan: 'pro', required_entitlement: 'premium_content', preview: true },
    };
    const catalog = fixtureCatalog([topic('t1', [pro])]);
    expect(isProOnlyProblem(pro)).toBe(true);
    expect(unlockHintForVerdict(pro, { locked: true, reason: 'plan' })).toEqual({
      min_plan: 'pro',
      required_entitlement: 'premium_content',
      preview: true,
    });
    expect(unlockHintForVerdict(pro, { locked: true, reason: 'sign-in' })).toEqual({
      min_plan: 'pro',
      required_entitlement: 'premium_content',
      preview: true,
      requires_auth: true,
    });
    for (const source of ['static', 'api'] as const) {
      for (const plan of ['free', 'starter']) {
        expect(catalogAccessVerdict(catalog, pro.id, { plan, isAnonymous: false }, source)).toEqual(
          {
            locked: true,
            read: true,
            practice: false,
            reason: 'plan',
          },
        );
      }
      expect(
        catalogAccessVerdict(catalog, pro.id, { plan: 'pro', isAnonymous: false }, source),
      ).toEqual(open);
    }
    expect(
      isProOnlyProblem({
        ...item('new-pro', 'problem', 't1'),
        unlock: { min_plan: 'pro', required_entitlement: 'premium_content' },
      }),
    ).toBe(true);
  });

  it('replaces historical Pro problem asks with sign-in while preserving redaction', () => {
    for (const snapshot of snapshots.slice(1)) {
      const catalog = fixtureCatalog([
        topic('t1', [{ ...item('deep', 'problem', 't1'), ...snapshot }]),
      ]);
      const verdict = catalogAccessVerdict(catalog, 'deep', guest, 'api');
      expect(verdict.locked).toBe(true);
      expect(verdict.reason).toBe('sign-in');
      expect(verdict.practice).toBe(false);
      expect(verdict.read).toBe(snapshot.unlock?.access === 'read');
      expect(isHardPlanWall(verdict)).toBe(false);
    }
  });

  it('preserves authored paywalls for non-problem content', () => {
    const catalog = fixtureCatalog([
      topic('t1', [
        { ...item('paid-lesson', 'reading', 't1'), locked: true, unlock: { min_plan: 'pro' } },
      ]),
    ]);
    const verdict = catalogAccessVerdict(
      catalog,
      'paid-lesson',
      { plan: 'free', isAnonymous: false },
      'api',
    );
    expect(verdict).toEqual({ locked: true, read: false, practice: false, reason: 'plan' });
    expect(isHardPlanWall(verdict)).toBe(true);
    expect(
      catalogAccessVerdict(catalog, 'paid-lesson', { plan: 'pro', isAnonymous: false }, 'api'),
    ).toEqual(open);
  });

  it('ignores unknown items', () => {
    expect(catalogLockVerdict(fixtureCatalog([]), 'missing', guest, 'static')).toEqual({
      locked: false,
    });
  });
});

describe('the curated free set', () => {
  const guest: CatalogLockViewer = { plan: 'free', isAnonymous: true };
  const freeAccount: CatalogLockViewer = { plan: 'free', isAnonymous: false };
  const pro: CatalogLockViewer = { plan: 'pro', isAnonymous: false };

  /** p1..p4 plus a reading and a quiz, with p1/p3 curated in that order. */
  function cat(): Catalog {
    return fixtureCatalog([
      topic('t1', [
        item('p1', 'problem', 't1', 'plug-p1'),
        item('p2', 'problem', 't1', 'plug-p2'),
        item('p3', 'problem', 't1', 'plug-p3'),
        item('p4', 'problem', 't1', 'plug-p4'),
        item('r1', 'reading', 't1'),
        item('z1', 'quiz', 't1'),
      ]),
    ]);
  }

  const set = (over: Partial<CatalogFreeSet> = {}): CatalogFreeSet => ({
    enabled: true,
    itemIds: ['p1', 'p3'],
    guestTasteCount: 1,
    ...over,
  });

  afterEach(() => setCatalogFreeSet(NO_FREE_SET));

  it('lets a free account practice every curated problem', () => {
    for (const id of ['p1', 'p3']) {
      expect(catalogAccessVerdict(cat(), id, freeAccount, 'static', set()), id).toEqual({
        locked: false,
        read: true,
        practice: true,
      });
    }
  });

  it('opens non-curated published problems to guests too', () => {
    expect(catalogAccessVerdict(cat(), 'p2', guest, 'static', set())).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('practice-gates non-curated problems for a free account', () => {
    for (const id of ['p2', 'p4']) {
      expect(catalogAccessVerdict(cat(), id, freeAccount, 'static', set()), id).toEqual({
        locked: false,
        read: true,
        practice: true,
      });
    }
  });

  it('opens curated problems beyond the legacy guest taste', () => {
    expect(catalogAccessVerdict(cat(), 'p1', guest, 'static', set())).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
    expect(catalogAccessVerdict(cat(), 'p3', guest, 'static', set())).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('honours a wider guest taste', () => {
    const wide = set({ guestTasteCount: 2 });
    expect(catalogAccessVerdict(cat(), 'p3', guest, 'static', wide).practice).toBe(true);
  });

  it('lets a guest practice beyond the first 10 curated problems', () => {
    const ten = Array.from({ length: 10 }, (_, index) => `g${index}`);
    const catalogTen = fixtureCatalog([
      topic('t1', [
        ...ten.map((id) => item(id, 'problem', 't1', `plug-${id}`)),
        item('g10', 'problem', 't1', 'plug-g10'),
      ]),
    ]);
    const free = set({ itemIds: [...ten, 'g10'], guestTasteCount: 10 });
    for (const id of ten) {
      expect(catalogAccessVerdict(catalogTen, id, guest, 'static', free).practice, id).toBe(true);
    }
    expect(catalogAccessVerdict(catalogTen, 'g10', guest, 'static', free)).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('opens everything for pro', () => {
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
      expect(catalogAccessVerdict(cat(), id, pro, 'static', set()).practice, id).toBe(true);
    }
  });

  it('never withholds readings or quizzes', () => {
    for (const id of ['r1', 'z1']) {
      expect(catalogAccessVerdict(cat(), id, guest, 'static', set()).practice, id).toBe(true);
    }
  });

  it('opens signed-in practice when the curated list is empty', () => {
    const empty = set({ itemIds: [] });
    expect(catalogAccessVerdict(cat(), 'p4', freeAccount, 'static', empty)).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('reads the module store when no set is passed', () => {
    const runtime = createTestRuntime();
    setCatalogFreeSet(set(), runtime);
    expect(catalogAccessVerdict(cat(), 'p2', freeAccount, 'static').practice).toBe(true);
    expect(curatedFreeRank('p3', undefined, runtime)).toBe(1);
    expect(curatedFreeRank('p2', undefined, runtime)).toBe(-1);
  });

  it('rebuilds the rank index on every publish', () => {
    const runtime = createTestRuntime();
    setCatalogFreeSet(set(), runtime);
    setCatalogFreeSet(set({ itemIds: ['p4'] }), runtime);
    // An admin edit must take effect without a reload: p4 in, p1 out.
    expect(curatedFreeRank('p4', undefined, runtime)).toBe(0);
    expect(curatedFreeRank('p1', undefined, runtime)).toBe(-1);
    expect(getCatalogFreeSet(runtime).enabled).toBe(true);
  });

  it('normalizes an enabled-but-empty publish to off', () => {
    const runtime = createTestRuntime();
    setCatalogFreeSet(set({ itemIds: [] }), runtime);
    expect(getCatalogFreeSet(runtime)).toEqual(NO_FREE_SET);
  });
});

describe('isRuleFree', () => {
  const problem = (courseId: string, difficulty?: string) =>
    ({ courseId, ...(difficulty ? { difficulty } : {}) }) as Parameters<typeof isRuleFree>[0];

  // Mirrored in backend/internal/platform/freeaccess/
  // rules.go `matcher.match`. Drift between the two is experienced as a card
  // that reads "Easy · Free" opening a wall, so each clause is pinned here
  // against the behaviour that file documents.
  it('matches a global difficulty in any chapter, case-insensitively', () => {
    expect(isRuleFree(problem('arrays', 'Easy'), { difficulties: ['Easy'] })).toBe(true);
    expect(isRuleFree(problem('arrays', 'easy'), { difficulties: ['EASY'] })).toBe(true);
    expect(isRuleFree(problem('arrays', 'Hard'), { difficulties: ['Easy'] })).toBe(false);
  });

  it('matches a whole chapter at every difficulty, and with none at all', () => {
    expect(isRuleFree(problem('design', 'Hard'), { courseIds: ['design'] })).toBe(true);
    expect(isRuleFree(problem('design'), { courseIds: ['design'] })).toBe(true);
  });

  it('keeps a per-course cell inside its course', () => {
    const cells = { courseDifficulties: { trees: ['Medium'] } };
    expect(isRuleFree(problem('trees', 'Medium'), cells)).toBe(true);
    expect(isRuleFree(problem('graphs', 'Medium'), cells)).toBe(false);
    expect(isRuleFree(problem('trees', 'Hard'), cells)).toBe(false);
  });

  it('never lets a missing rating ride a difficulty rule', () => {
    // One ticked box would otherwise free every unrated problem in the
    // catalog — the single most expensive way these two could disagree.
    expect(isRuleFree(problem('arrays'), { difficulties: ['Easy'] })).toBe(false);
    expect(isRuleFree(problem('arrays'), { courseDifficulties: { arrays: ['Easy'] } })).toBe(false);
  });

  it('frees nothing without rules', () => {
    expect(isRuleFree(problem('arrays', 'Easy'), undefined)).toBe(false);
    expect(isRuleFree(problem('arrays', 'Easy'), {})).toBe(false);
  });
});

describe('hasFreeRules', () => {
  it('reads a blank or empty policy as no policy', () => {
    // `setCatalogFreeSet` and the server both treat "enabled with nothing in
    // it" as OFF; this is the predicate both sides ask.
    expect(hasFreeRules(undefined)).toBe(false);
    expect(hasFreeRules({})).toBe(false);
    expect(hasFreeRules({ difficulties: [], courseIds: [], courseDifficulties: {} })).toBe(false);
    expect(hasFreeRules({ difficulties: [''] })).toBe(false);
    expect(hasFreeRules({ courseDifficulties: { arrays: [] } })).toBe(false);
    expect(hasFreeRules({ courseDifficulties: { arrays: ['Easy'] } })).toBe(true);
    expect(hasFreeRules({ difficulties: ['Easy'] })).toBe(true);
  });

  it('does not report a whitespace-only entry as a configured rule', () => {
    // '   ' is truthy to Array.some(Boolean) but matches nothing in
    // isRuleFree, which trims first — the mismatch would report
    // `enabled: true` for a policy that frees zero items.
    expect(hasFreeRules({ difficulties: ['   '] })).toBe(false);
    expect(hasFreeRules({ courseIds: ['  \t '] })).toBe(false);
    expect(hasFreeRules({ courseDifficulties: { arrays: ['   '] } })).toBe(false);
  });
});

describe('category free-access rules', () => {
  const guest: CatalogLockViewer = { plan: 'free', isAnonymous: true };
  const freeAccount: CatalogLockViewer = { plan: 'free', isAnonymous: false };

  // A two-course catalog rated the way the real one is: one chapter of mixed
  // difficulty, one chapter an operator wants free whole.
  const rated = (id: string, courseId: string, difficulty?: Item['difficulty']): Item => ({
    ...item(id, 'problem', `${courseId}-all`),
    courseId,
    ...(difficulty ? { difficulty } : {}),
  });
  const cat = () =>
    fixtureCatalog([
      {
        id: 'arrays-all',
        title: 'Arrays',
        courseId: 'arrays',
        items: [
          rated('a1', 'arrays', 'Medium'),
          rated('a2', 'arrays', 'Easy'),
          rated('a3', 'arrays', 'Hard'),
          rated('a4', 'arrays'),
        ],
      },
      {
        id: 'design-all',
        title: 'System Design',
        courseId: 'design',
        items: [rated('d1', 'design', 'Medium'), rated('d2', 'design', 'Hard')],
      },
    ]);

  // The shipped policy: every Easy problem in every chapter, plus the whole
  // System Design chapter.
  const shipped = (over: Partial<CatalogFreeSet> = {}): CatalogFreeSet => ({
    enabled: true,
    itemIds: [],
    guestTasteCount: 1,
    rules: { difficulties: ['Easy'], courseIds: ['design'] },
    keepStarterProblems: true,
    ...over,
  });

  afterEach(() => setCatalogFreeSet(NO_FREE_SET));

  it('frees rule-matched problems for a free account with no curated list at all', () => {
    for (const id of ['a2', 'd1', 'd2']) {
      expect(catalogAccessVerdict(cat(), id, freeAccount, 'static', shipped()).practice, id).toBe(
        true,
      );
    }
  });

  it('opens unrated problems for signed-in accounts', () => {
    expect(catalogAccessVerdict(cat(), 'a4', freeAccount, 'static', shipped()).practice).toBe(true);
  });

  it('keeps the starter allowance underneath the rules', () => {
    // a1 is the first problem of its chapter and free today. Publishing a
    // policy must never take that away.
    const verdict = catalogAccessVerdict(cat(), 'a1', freeAccount, 'static', shipped());
    expect(verdict.practice).toBe(true);
    expect(catalogAccessVerdict(cat(), 'a3', freeAccount, 'static', shipped()).practice).toBe(true);
  });

  it('keeps signed-in practice open when starter access is disabled', () => {
    const strict = shipped({ keepStarterProblems: false });
    expect(catalogAccessVerdict(cat(), 'a1', freeAccount, 'static', strict).practice).toBe(true);
    expect(catalogAccessVerdict(cat(), 'a2', freeAccount, 'static', strict).practice).toBe(true);
  });

  it('opens a rule-freed problem for guests', () => {
    expect(catalogAccessVerdict(cat(), 'd2', guest, 'static', shipped())).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('leaves the starter allowance open for a guest even on a rule-matched item', () => {
    // d1 is BOTH rank 0 of its topic (open under the legacy floor) AND
    // rule-matched (the whole 'design' chapter is free). A guest who fails
    // the rule's own guest gate (no guestPreview) must still fall through to
    // the floor check — the floor is underneath the rule, not skipped by it.
    // Mirrors positionalPaywallFor on the server, which only skips the floor
    // when freeSetPracticeable already said yes for THIS viewer.
    expect(catalogAccessVerdict(cat(), 'd1', guest, 'static', shipped())).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('opens rule matches to guests when the operator opted in', () => {
    const open = shipped({
      rules: { difficulties: ['Easy'], courseIds: ['design'], guestPreview: true },
    });
    expect(catalogAccessVerdict(cat(), 'd2', guest, 'static', open).practice).toBe(true);
  });

  it('opens signed-in practice beyond per-course rules', () => {
    const cells = shipped({ rules: { courseDifficulties: { arrays: ['Hard'] } } });
    expect(catalogAccessVerdict(cat(), 'a3', freeAccount, 'static', cells).practice).toBe(true);
    expect(catalogAccessVerdict(cat(), 'd2', freeAccount, 'static', cells).practice).toBe(true);
  });

  it('publishes a rules-only policy through the module store', () => {
    const runtime = createTestRuntime();
    setCatalogFreeSet(shipped(), runtime);
    expect(getCatalogFreeSet(runtime).enabled).toBe(true);
    expect(catalogAccessVerdict(cat(), 'a2', freeAccount, 'static').practice).toBe(true);
  });

  it('normalizes a policy with neither ids nor rules to off', () => {
    setCatalogFreeSet(shipped({ rules: {} }));
    expect(getCatalogFreeSet()).toEqual(NO_FREE_SET);
  });

  it('frees a locked placement through a sibling placement of the same problem', () => {
    // The same underlying problem placed twice: once inside the Easy-rated,
    // rule-freed 'arrays' chapter, and again as a Hard, unrated-by-any-rule
    // reference-bank copy that isn't rank 0 either. Mirrors the server's
    // freeSetPracticeable, which fans out across itemsByProblem so a problem
    // reachable through ANY legitimately free slot is never locked by an
    // unrelated second placement.
    const multi = fixtureCatalog([
      {
        id: 'arrays-all',
        title: 'Arrays',
        courseId: 'arrays',
        items: [
          rated('spacer', 'arrays', 'Medium'),
          { ...rated('easy-copy', 'arrays', 'Easy'), pluginId: 'shared-plug' },
        ],
      },
      {
        id: 'refbank-all',
        title: 'Reference bank',
        courseId: 'reference-bank',
        items: [
          rated('rb-spacer', 'reference-bank', 'Hard'),
          { ...rated('hard-copy', 'reference-bank', 'Hard'), pluginId: 'shared-plug' },
        ],
      },
    ]);
    const verdict = catalogAccessVerdict(multi, 'hard-copy', freeAccount, 'static', shipped());
    expect(verdict.practice).toBe(true);
  });
});

describe('itemAccessRank', () => {
  const rated = (id: string, difficulty?: Item['difficulty']): Item => ({
    ...item(id, 'problem', 't1', `plug-${id}`),
    courseId: 'arrays',
    ...(difficulty ? { difficulty } : {}),
  });

  /** a1 is rank 0 of its topic (the starter allowance); a2/a3 are past it. */
  const cat = () =>
    fixtureCatalog([
      topic('t1', [
        rated('a1', 'Medium'),
        rated('a2', 'Easy'),
        rated('a3', 'Hard'),
        item('r1', 'reading', 't1'),
        item('z1', 'quiz', 't1'),
      ]),
    ]);

  const rankOf = (id: string, free?: CatalogFreeSet) => {
    const catalog = cat();
    return itemAccessRank(catalog, catalog.getItem(id), free);
  };

  afterEach(() => setCatalogFreeSet(NO_FREE_SET));

  it('ranks every published problem free even with a legacy guest taste', () => {
    const curated: CatalogFreeSet = {
      enabled: true,
      itemIds: ['a1', 'a2'],
      guestTasteCount: 1,
    };
    expect(rankOf('a1', curated)).toBe(ACCESS_RANK_FREE);
    expect(rankOf('a2', curated)).toBe(ACCESS_RANK_FREE);
    expect(rankOf('a3', curated)).toBe(ACCESS_RANK_FREE);
  });

  it('ranks a rule match free regardless of the legacy guest preview', () => {
    const gated: CatalogFreeSet = {
      enabled: true,
      itemIds: [],
      guestTasteCount: 0,
      rules: { difficulties: ['Easy'] },
    };
    expect(rankOf('a2', gated)).toBe(ACCESS_RANK_FREE);
    expect(rankOf('a2', { ...gated, rules: { difficulties: ['Easy'], guestPreview: true } })).toBe(
      ACCESS_RANK_FREE,
    );
  });

  it('keeps every known item free when a legacy starter allowance is disabled', () => {
    // a1 opens for a guest under the legacy floor even though no rule names
    // it, so a published policy must not push it below rule-matched problems.
    const gated: CatalogFreeSet = {
      enabled: true,
      itemIds: [],
      guestTasteCount: 0,
      rules: { difficulties: ['Easy'] },
    };
    expect(rankOf('a1', gated)).toBe(ACCESS_RANK_FREE);
    expect(rankOf('a1', { ...gated, keepStarterProblems: false })).toBe(ACCESS_RANK_FREE);
  });

  it('never ranks a reading or quiz below free', () => {
    const strict: CatalogFreeSet = {
      enabled: true,
      itemIds: ['a1'],
      guestTasteCount: 0,
      keepStarterProblems: false,
    };
    for (const id of ['r1', 'z1']) expect(rankOf(id, strict), id).toBe(ACCESS_RANK_FREE);
  });

  it('does not use the retired positional rule when no policy is published', () => {
    expect(rankOf('a1', NO_FREE_SET)).toBe(ACCESS_RANK_FREE);
    expect(rankOf('a2', NO_FREE_SET)).toBe(ACCESS_RANK_FREE);
  });

  it('reads the module store when no set is passed', () => {
    setCatalogFreeSet({ enabled: true, itemIds: ['a1', 'a2'], guestTasteCount: 1 });
    expect(rankOf('a2')).toBe(ACCESS_RANK_FREE);
  });

  it('ranks a missing item as pro so a hole cannot lead a list', () => {
    expect(itemAccessRank(cat(), undefined)).toBe(ACCESS_RANK_PRO);
  });
});

describe('isFreeSetPracticeMember', () => {
  afterEach(() => setCatalogFreeSet(NO_FREE_SET));

  it('keeps published sign-in-locked rows in the Free Practice set', () => {
    const catalog = fixtureCatalog([
      topic('t1', [
        {
          ...item('account', 'problem', 't1', 'plug-account'),
          locked: true,
          unlock: {
            min_plan: 'free',
            required_entitlement: 'premium_content',
            requires_auth: true,
            access: 'read',
          },
        },
      ]),
    ]);
    const free: CatalogFreeSet = {
      enabled: true,
      itemIds: ['account'],
      guestTasteCount: 0,
      keepStarterProblems: false,
    };
    const account = catalog.getItem('account')!;
    expect(hasAuthoredProblemPaywall(account)).toBe(false);
    expect(isFreeSetPracticeMember(catalog, account, free)).toBe(true);
  });

  it('includes formerly paid rows when they are in the curated plan', () => {
    const catalog = fixtureCatalog([
      topic('t1', [
        item('open', 'problem', 't1', 'plug-open'),
        { ...item('paid', 'problem', 't1', 'plug-paid'), unlock: { required_plan: 'pro' } },
        item('other', 'problem', 't1', 'plug-other'),
      ]),
    ]);
    const free: CatalogFreeSet = {
      enabled: true,
      itemIds: ['open', 'paid'],
      guestTasteCount: 0,
      keepStarterProblems: false,
    };
    expect(isFreeSetPracticeMember(catalog, catalog.getItem('open')!, free)).toBe(true);
    expect(isFreeSetPracticeMember(catalog, catalog.getItem('paid')!, free)).toBe(true);
    expect(isFreeSetPracticeMember(catalog, catalog.getItem('other')!, free)).toBe(false);
    expect(hasAuthoredProblemPaywall(catalog.getItem('paid')!)).toBe(true);
    expect(
      catalogAccessVerdict(catalog, 'paid', { plan: 'free', isAnonymous: false }, 'static', free),
    ).toEqual({ locked: false, read: true, practice: true });
  });
});

describe('accessRankComparator', () => {
  afterEach(() => setCatalogFreeSet(NO_FREE_SET));

  it('orders guest practice before problems requiring sign-in', () => {
    const catalog = fixtureCatalog([
      topic('t1', [
        item('p1', 'problem', 't1', 'plug-p1'),
        item('p2', 'problem', 't1', 'plug-p2'),
        item('p3', 'problem', 't1', 'plug-p3'),
      ]),
    ]);
    const free: CatalogFreeSet = { enabled: true, itemIds: ['p1', 'p3'], guestTasteCount: 1 };
    const compare = accessRankComparator(catalog, free);
    const sorted = [...catalog.items].sort(compare);
    expect(sorted.map((entry) => entry.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('reports equal rank as a tie so callers keep their own order', () => {
    const catalog = fixtureCatalog([
      topic('t1', [item('p1', 'problem', 't1', 'plug-p1'), item('r1', 'reading', 't1')]),
    ]);
    const compare = accessRankComparator(catalog, NO_FREE_SET);
    expect(compare(catalog.getItem('p1'), catalog.getItem('r1'))).toBe(0);
  });

  it('sinks a missing item below a free problem', () => {
    const catalog = fixtureCatalog([topic('t1', [item('p1', 'problem', 't1', 'plug-p1')])]);
    const compare = accessRankComparator(catalog, NO_FREE_SET);
    expect(compare(undefined, catalog.getItem('p1'))).toBeGreaterThan(0);
  });
});

describe('catalogFreeSetGeneration', () => {
  it('advances when the published policy actually changes', () => {
    const runtime = createTestRuntime();
    const before = catalogFreeSetGeneration(runtime);
    setCatalogFreeSet({ enabled: true, itemIds: ['p1'], guestTasteCount: 1 }, runtime);
    expect(catalogFreeSetGeneration(runtime)).toBeGreaterThan(before);
  });

  it('does not advance when the same policy is republished', () => {
    const runtime = createTestRuntime();
    setCatalogFreeSet({ enabled: true, itemIds: ['p1'], guestTasteCount: 1 }, runtime);
    const afterFirst = catalogFreeSetGeneration(runtime);
    setCatalogFreeSet({ enabled: true, itemIds: ['p1'], guestTasteCount: 1 }, runtime);
    expect(catalogFreeSetGeneration(runtime)).toBe(afterFirst);
  });
});

describe('unlockHintForVerdict', () => {
  it('returns nothing for an open verdict', () => {
    expect(unlockHintForVerdict(undefined, { locked: false })).toBeUndefined();
  });

  it('prefers the item’s own painted hint', () => {
    const unlock = { min_plan: 'pro' };
    expect(unlockHintForVerdict({ unlock }, { locked: true, reason: 'plan' })).toBe(unlock);
  });

  it('fabricates the API shape for a sign-in lock', () => {
    expect(unlockHintForVerdict(undefined, { locked: true, reason: 'sign-in' })).toEqual({
      min_plan: 'free',
      required_entitlement: 'premium_content',
      requires_auth: true,
    });
  });

  it('replaces a stale Pro hint when the current problem verdict asks for sign-in', () => {
    expect(
      unlockHintForVerdict(
        { unlock: { min_plan: 'pro', required_plan: 'pro' } },
        { locked: true, reason: 'sign-in' },
      ),
    ).toEqual({ min_plan: 'free', required_entitlement: 'premium_content', requires_auth: true });
  });

  it('turns a legacy locked verdict into a Pro hint', () => {
    expect(unlockHintForVerdict(undefined, { locked: false, reason: 'plan' })).toEqual({
      min_plan: 'pro',
    });
  });

  it('fabricates a pro hint for a plan lock', () => {
    expect(unlockHintForVerdict(undefined, { locked: true, reason: 'plan' })).toEqual({
      min_plan: 'pro',
    });
  });
});

describe('plan ranking on free text', () => {
  const pro: Partial<Item> = { locked: true, unlock: { min_plan: 'pro' } };
  const cat = () => fixtureCatalog([topic('t1', [{ ...item('p', 'problem', 't1'), ...pro }])]);

  it('walls a Pro row for a viewer whose plan id is an Object.prototype member', () => {
    for (const plan of ['toString', 'constructor', '__proto__']) {
      const viewer: CatalogLockViewer = { plan, isAnonymous: false };
      expect(catalogAccessVerdict(cat(), 'p', viewer, 'api', NO_FREE_SET).locked, plan).toBe(true);
    }
  });

  it('matches plan ids case- and whitespace-insensitively', () => {
    const viewer: CatalogLockViewer = { plan: ' Pro ', isAnonymous: false };
    expect(catalogAccessVerdict(cat(), 'p', viewer, 'api', NO_FREE_SET).locked).toBe(false);
    expect(hasAuthoredProblemPaywall({ unlock: { min_plan: 'toString' } })).toBe(false);
  });
});

describe('pro problem library split', () => {
  const cat = () =>
    fixtureCatalog([
      topic('t1', [
        {
          ...item('binary-search-recursive', 'problem', 't1', 'binary-search-recursive'),
          accessTier: 'pro',
          locked: true,
        },
        item('free-problem-sample', 'problem', 't1', 'free-problem-sample'),
      ]),
    ]);

  it('ranks pro problems as ACCESS_RANK_PRO and free problems as ACCESS_RANK_FREE', () => {
    const catalog = cat();
    expect(itemAccessRank(catalog, catalog.getItem('binary-search-recursive'))).toBe(
      ACCESS_RANK_PRO,
    );
    expect(itemAccessRank(catalog, catalog.getItem('free-problem-sample'))).toBe(ACCESS_RANK_FREE);
  });

  it('excludes pro problems from free set practice membership', () => {
    const catalog = cat();
    const proItem = catalog.getItem('binary-search-recursive')!;
    expect(isFreeSetPracticeMember(catalog, proItem)).toBe(false);
  });

  it('grants readable preview to free/guest learners and open access to pro', () => {
    const catalog = cat();
    const guest: CatalogLockViewer = { plan: 'free', isAnonymous: true };
    const member: CatalogLockViewer = { plan: 'free', isAnonymous: false };
    const pro: CatalogLockViewer = { plan: 'pro', isAnonymous: false };

    // Guest gets readable verdict with sign-in reason
    const guestVerdict = catalogAccessVerdict(catalog, 'binary-search-recursive', guest, 'static');
    expect(guestVerdict).toEqual({
      locked: true,
      read: true,
      practice: false,
      reason: 'sign-in',
    });

    // Signed-in free learner gets readable verdict with plan reason
    const memberVerdict = catalogAccessVerdict(
      catalog,
      'binary-search-recursive',
      member,
      'static',
    );
    expect(memberVerdict).toEqual({
      locked: true,
      read: true,
      practice: false,
      reason: 'plan',
    });

    // Pro learner gets open access
    const proVerdict = catalogAccessVerdict(catalog, 'binary-search-recursive', pro, 'static');
    expect(proVerdict).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
  });

  it('respects dynamic live unlock payloads over static sets', () => {
    // A live catalog can mark an authored problem free.
    const dynamicallyFreedItem: Pick<Item, 'id' | 'kind' | 'unlock'> = {
      id: 'binary-search-recursive',
      kind: 'problem',
      unlock: {
        min_plan: 'free',
        required_entitlement: 'basic_content',
      },
    };
    expect(isProOnlyProblem(dynamicallyFreedItem)).toBe(false);

    // A live catalog can require Pro for an authored problem.
    const dynamicallyGatedItem: Pick<Item, 'id' | 'kind' | 'unlock'> = {
      id: 'two-sum-sorted',
      kind: 'problem',
      unlock: {
        min_plan: 'pro',
        required_entitlement: 'premium_content',
      },
    };
    expect(isProOnlyProblem(dynamicallyGatedItem)).toBe(true);
  });

  it('lets the live accessTier decide over the unlock hint and the static list', () => {
    // The live stamp wins when an admin opens a problem to Free.
    const opened: Pick<Item, 'id' | 'kind' | 'unlock' | 'accessTier'> = {
      id: 'binary-search-recursive',
      kind: 'problem',
      accessTier: 'free',
    };
    expect(isProOnlyProblem(opened)).toBe(false);
    // The stamp also beats a stale Pro hint left on an older snapshot.
    expect(
      isProOnlyProblem({
        ...opened,
        unlock: { min_plan: 'pro', required_entitlement: 'premium_content' },
      }),
    ).toBe(false);

    // An admin walled a statically-free problem.
    const walled: Pick<Item, 'id' | 'kind' | 'unlock' | 'accessTier'> = {
      id: 'free-problem-sample',
      kind: 'problem',
      accessTier: 'pro',
    };
    expect(isProOnlyProblem(walled)).toBe(true);
    // Non-problems are never in the Pro library.
    expect(isProOnlyProblem({ id: 'r', kind: 'reading', accessTier: 'pro' })).toBe(false);
  });

  it('follows the live tier through access verdicts, ranks, and chip hints', () => {
    const catalog = fixtureCatalog([
      topic('t1', [
        {
          ...item('binary-search-recursive', 'problem', 't1', 'binary-search-recursive'),
          accessTier: 'free',
        },
        {
          // What the API paints for a Free member on a Pro problem.
          ...item('free-problem-sample', 'problem', 't1', 'free-problem-sample'),
          accessTier: 'pro',
          locked: true,
          unlock: {
            min_plan: 'pro',
            required_entitlement: 'premium_content',
            preview: true,
            access: 'read',
          },
        },
      ]),
    ]);
    const member: CatalogLockViewer = { plan: 'free', isAnonymous: false };

    expect(itemAccessRank(catalog, catalog.getItem('binary-search-recursive'))).toBe(
      ACCESS_RANK_FREE,
    );
    expect(itemAccessRank(catalog, catalog.getItem('free-problem-sample'))).toBe(ACCESS_RANK_PRO);
    expect(catalogAccessVerdict(catalog, 'binary-search-recursive', member, 'api')).toMatchObject({
      locked: false,
    });
    expect(catalogAccessVerdict(catalog, 'free-problem-sample', member, 'api')).toMatchObject({
      locked: true,
      read: true,
      practice: false,
    });
    expect(
      unlockHintForVerdict(catalog.getItem('free-problem-sample'), {
        locked: true,
        reason: 'plan',
      }),
    ).toMatchObject({ min_plan: 'pro', required_entitlement: 'premium_content' });
  });

  it('opens a Pro problem the live catalog left open for this member (a bought offer)', () => {
    const held = {
      ...item('free-problem-sample', 'problem', 't1', 'free-problem-sample'),
      accessTier: 'pro' as const,
    };
    const catalog = fixtureCatalog([topic('t1', [held])]);
    const member: CatalogLockViewer = { plan: 'free', isAnonymous: false };
    const guest: CatalogLockViewer = { plan: 'free', isAnonymous: true };

    expect(catalogAccessVerdict(catalog, held.id, member, 'api')).toEqual({
      locked: false,
      read: true,
      practice: true,
    });
    // Still in the Pro library for chips and ranks.
    expect(itemAccessRank(catalog, catalog.getItem(held.id))).toBe(ACCESS_RANK_PRO);
    // The bundled catalog carries no per-viewer verdict, and a guest holds nothing.
    expect(catalogAccessVerdict(catalog, held.id, member, 'static')).toMatchObject({
      locked: true,
      practice: false,
    });
    expect(catalogAccessVerdict(catalog, held.id, guest, 'api')).toMatchObject({
      locked: true,
      practice: false,
    });
  });

  it('treats authored problems as free before any live tier or unlock hint', () => {
    expect(isProOnlyProblem({ id: 'binary-search-recursive', kind: 'problem' })).toBe(false);
    expect(isProOnlyProblem({ id: 'free-problem-sample', kind: 'problem' })).toBe(false);
  });
});
