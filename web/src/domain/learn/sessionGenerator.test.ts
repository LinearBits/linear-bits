import { describe, expect, it } from 'vitest';
import type {
  SessionCandidate,
  SessionDraft,
  SessionItemProgress,
  SessionRequest,
  SessionSignals,
} from '@linearbits/shared';
import { COURSE_GROUP_ORDER, SOURCE_TO_GROUP } from '@/content/courseGrouping';
import categoryGrouping from './__fixtures__/categoryGrouping.json';
import goldenVector from './__fixtures__/sessionGoldenVector.json';
import sessionScenarios from './__fixtures__/sessionScenarios.json';
import {
  compareIds,
  fnv1a32,
  generateSession,
  mulberry32,
  SESSION_ROOT_CATEGORIES,
} from './sessionGenerator';

const NOW = 1_784_937_600_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const bare = (
  itemId: string,
  categoryId: string,
  over: Partial<SessionCandidate> = {},
): SessionCandidate => ({
  itemId,
  categoryId,
  skillIds: [categoryId],
  prereqItemIds: [],
  sortOrder: 0,
  ...over,
});

const item = (
  itemId: string,
  categoryId: string,
  over: Partial<SessionCandidate> = {},
): SessionCandidate =>
  bare(itemId, categoryId, { difficulty: 'Medium', estimatedMinutes: 18, ...over });

const req = (budgetMinutes: number, over: Partial<SessionRequest> = {}): SessionRequest => ({
  budgetMinutes,
  seed: 'seed-1',
  now: NOW,
  ...over,
});

const sig = (over: Partial<SessionSignals> = {}): SessionSignals => ({
  dueReviewItemIds: [],
  masteryBySkill: {},
  progressByItem: {},
  ...over,
});

const attempted = (over: Partial<SessionItemProgress> = {}): SessionItemProgress => ({
  attempts: 1,
  mastered: false,
  lastAttemptAt: NOW - 100 * HOUR,
  lastCorrect: false,
  ...over,
});

describe('determinism primitives', () => {
  it('fnv1a32 matches the canonical vectors', () => {
    expect(fnv1a32('')).toBe(2166136261);
    expect(fnv1a32('a')).toBe(3826002220);
    expect(fnv1a32('user-42:2026-07-24:0')).toBe(775365100);
  });

  it('mulberry32 emits the locked parity stream', () => {
    const rng = mulberry32(fnv1a32('user-42:2026-07-24:0'));
    expect(rng()).toBe(0.5276784072630107);
    expect(rng()).toBe(0.8457741374149919);
    expect(rng()).toBe(0.9464544772636145);
  });

  it('compareIds orders by Unicode code point, matching Go UTF-8 byte order', () => {
    // U+F8FF (BMP, in E000..FFFF) vs U+1F600 (supplementary plane). By code
    // point 0xF8FF < 0x1F600, so the BMP id sorts first — the same order Go's
    // byte comparison of "item-" < "item-\U0001F600" produces (true).
    const bmp = `item-${String.fromCodePoint(0xf8ff)}`;
    const supplementary = `item-${String.fromCodePoint(0x1f600)}`;
    expect(compareIds(bmp, supplementary)).toBe(-1);
    expect(compareIds(supplementary, bmp)).toBe(1);
    expect(compareIds(bmp, bmp)).toBe(0);
    // The raw JS `<` operator (UTF-16 code units) disagrees for this exact pair —
    // it would sort the supplementary id first — which is the bug compareIds fixes.
    expect(bmp < supplementary).toBe(false);
    // Ordinary ASCII/BMP ids keep the obvious order.
    expect(compareIds('arr-a', 'arr-b')).toBe(-1);
    expect(compareIds('abc', 'abcd')).toBe(-1);
  });
});

describe('generateSession', () => {
  it('produces identical drafts for the same seed and a valid draft for another', () => {
    const pool = [
      item('arr-a', 'arrays'),
      item('arr-b', 'arrays'),
      item('arr-c', 'arrays'),
      item('arr-d', 'arrays'),
    ];
    const signals = sig({
      dueReviewItemIds: ['ghost-review'],
      masteryBySkill: { arrays: 50 },
    });
    const first = generateSession(req(60), signals, pool);
    const second = generateSession(req(60), signals, pool);
    expect(second).toStrictEqual(first);

    const reseeded = generateSession(req(60, { seed: 'seed-2' }), signals, pool);
    expect(reseeded.items).toHaveLength(2);
    expect(reseeded.totalMinutes).toBe(36);
    expect(new Set(reseeded.items.map((i) => i.itemId)).size).toBe(2);
  });

  it('keeps totalMinutes within budget plus slack', () => {
    const pool = [
      item('arr-a', 'arrays'),
      item('arr-b', 'arrays'),
      item('arr-c', 'arrays'),
      item('arr-d', 'arrays'),
      item('str-a', 'strings'),
      item('str-b', 'strings'),
      item('str-c', 'strings'),
      item('str-d', 'strings'),
    ];
    const draft = generateSession(
      req(50),
      sig({ dueReviewItemIds: ['ghost-review'], masteryBySkill: { arrays: 40, strings: 45 } }),
      pool,
    );
    expect(draft.totalMinutes).toBeLessThanOrEqual(50 + 5);
    expect(draft.totalMinutes).toBe(54);
    expect(draft.warnings).not.toContain('overflow');
  });

  it('caps overdue reviews: budget 30 with five 10-minute due picks exactly one review', () => {
    const ids = ['rev-1', 'rev-2', 'rev-3', 'rev-4', 'rev-5'];
    const pool = ids.map((id) => item(id, 'arrays', { estimatedMinutes: 10 }));
    const draft = generateSession(req(30), sig({ dueReviewItemIds: ids }), pool);
    const reviews = draft.items.filter((i) => i.reason === 'overdue_review');
    expect(reviews).toHaveLength(1);
    expect(reviews[0]?.itemId).toBe('rev-1');
    expect(draft.items[0]?.reason).toBe('overdue_review');
  });

  it('orders due reviews before coverage picks', () => {
    const pool = [
      item('due-1', 'arrays', { estimatedMinutes: 10 }),
      item('due-2', 'arrays', { estimatedMinutes: 10 }),
      item('arr-a', 'arrays'),
      item('str-a', 'strings'),
      item('str-b', 'strings'),
    ];
    const draft = generateSession(
      req(60),
      sig({ dueReviewItemIds: ['due-1', 'due-2'], masteryBySkill: { arrays: 50, strings: 55 } }),
      pool,
    );
    expect(draft.items[0]).toMatchObject({ itemId: 'due-1', reason: 'overdue_review' });
    expect(draft.items[1]).toMatchObject({ itemId: 'due-2', reason: 'overdue_review' });
    expect(draft.items.slice(2).every((i) => i.reason !== 'overdue_review')).toBe(true);
  });

  it('cold start uses root categories with sortOrder ranking, no Hard, no stretch', () => {
    const pool = [
      item('arr-e2', 'arrays', { difficulty: 'Easy', estimatedMinutes: 10, sortOrder: 1 }),
      item('arr-e1', 'arrays', { difficulty: 'Easy', estimatedMinutes: 10, sortOrder: 2 }),
      item('arr-m1', 'arrays', { sortOrder: 3 }),
      item('arr-h1', 'arrays', { difficulty: 'Hard', estimatedMinutes: 25, sortOrder: 4 }),
      item('gr-e', 'graphs', { difficulty: 'Easy', estimatedMinutes: 10, sortOrder: 1 }),
      item('gr-m', 'graphs', { sortOrder: 2 }),
      item('math-e', 'math', { difficulty: 'Easy', estimatedMinutes: 10, sortOrder: 1 }),
      item('str-e', 'strings', { difficulty: 'Easy', estimatedMinutes: 10, sortOrder: 1 }),
    ];
    const draft = generateSession(req(60), sig(), pool);
    expect(draft.items.map((i) => i.itemId)).toStrictEqual([
      'arr-e2',
      'arr-e1',
      'gr-e',
      'math-e',
      'arr-m1',
    ]);
    expect(draft.items[0]?.reason).toBe('warmup');
    expect(draft.items.some((i) => i.categoryId === 'strings')).toBe(false);
    expect(draft.items.some((i) => i.difficulty === 'Hard')).toBe(false);
    expect(draft.items.some((i) => i.reason === 'stretch')).toBe(false);
    // A fresh user has zero evidence, so catMastery is the all-defaults mean
    // (50, <80). Reasons must stay warmup/coverage only — never 'weak_skill'.
    expect(draft.items.every((i) => i.reason === 'warmup' || i.reason === 'coverage')).toBe(true);
    expect(draft.items.some((i) => i.reason === 'weak_skill')).toBe(false);
  });

  it('focus filters everything including due reviews', () => {
    const pool = [
      item('arr-due', 'arrays', { estimatedMinutes: 10 }),
      item('str-a', 'strings', { estimatedMinutes: 12 }),
      item('str-b', 'strings', { estimatedMinutes: 12 }),
      item('str-c', 'strings', { estimatedMinutes: 12 }),
    ];
    const draft = generateSession(
      req(30, { focusCategories: ['strings'] }),
      sig({ dueReviewItemIds: ['arr-due'], masteryBySkill: { strings: 50 } }),
      pool,
    );
    expect(draft.items.length).toBeGreaterThan(0);
    expect(draft.items.every((i) => i.categoryId === 'strings')).toBe(true);
    expect(draft.items.some((i) => i.reason === 'overdue_review')).toBe(false);
    expect(draft.warnings).toContain('underfilled');
    expect(draft.warnings).not.toContain('focus_relaxed');
    expect(draft.warnings).not.toContain('focus_unknown');
  });

  it('fills the weakest category first with weak_skill reason', () => {
    const pool = [
      item('arr-a1', 'arrays'),
      item('arr-a2', 'arrays'),
      item('str-s1', 'strings'),
      item('str-s2', 'strings'),
    ];
    const draft = generateSession(
      req(45),
      sig({
        masteryBySkill: { arrays: 30, strings: 90 },
        progressByItem: { 'arr-a1': attempted(), 'str-s1': attempted() },
      }),
      pool,
    );
    expect(draft.items[0]).toMatchObject({ categoryId: 'arrays', reason: 'weak_skill' });
    expect(draft.items[1]).toMatchObject({ categoryId: 'strings', reason: 'coverage' });
  });

  it('excludes recent passes from coverage but allows them as reviews', () => {
    const pool = [
      item('arr-rec', 'arrays', { estimatedMinutes: 10 }),
      item('arr-o1', 'arrays', { estimatedMinutes: 10 }),
      item('arr-o2', 'arrays', { estimatedMinutes: 10 }),
    ];
    const recentPass = {
      'arr-rec': attempted({ lastAttemptAt: NOW - HOUR, lastCorrect: true }),
    };

    const asReview = generateSession(
      req(30),
      sig({
        dueReviewItemIds: ['arr-rec'],
        masteryBySkill: { arrays: 50 },
        progressByItem: recentPass,
      }),
      pool,
    );
    expect(asReview.items[0]).toMatchObject({ itemId: 'arr-rec', reason: 'overdue_review' });

    const asCoverage = generateSession(
      req(30),
      sig({ masteryBySkill: { arrays: 50 }, progressByItem: recentPass }),
      pool,
    );
    expect(asCoverage.items.some((i) => i.itemId === 'arr-rec')).toBe(false);
    expect(asCoverage.warnings).not.toContain('relaxed_recent');
  });

  it('tiny budget admits the cheapest item and warns overflow', () => {
    const draft = generateSession(req(15), sig(), [item('arr-only', 'arrays')]);
    expect(draft.items).toHaveLength(1);
    expect(draft.items[0]).toMatchObject({ itemId: 'arr-only', reason: 'coverage' });
    expect(draft.totalMinutes).toBe(18);
    expect(draft.warnings).toStrictEqual(['overflow']);
  });

  it('defaults missing metadata to Medium 18, Easy 12, Hard 25', () => {
    const pool = [
      bare('arr-nometa', 'arrays'),
      bare('arr-easy', 'arrays', { difficulty: 'Easy' }),
      bare('arr-hard', 'arrays', { difficulty: 'Hard' }),
    ];
    const draft = generateSession(
      req(60),
      sig({ masteryBySkill: { arrays: 50 }, progressByItem: { 'arr-nometa': attempted() } }),
      pool,
    );
    expect(draft.items.map((i) => i.itemId)).toStrictEqual(['arr-easy', 'arr-nometa', 'arr-hard']);
    expect(draft.items[0]).toMatchObject({
      difficulty: 'Easy',
      estimatedMinutes: 12,
      reason: 'warmup',
    });
    expect(draft.items[1]).toMatchObject({ difficulty: 'Medium', estimatedMinutes: 18 });
    expect(draft.items[2]).toMatchObject({ difficulty: 'Hard', estimatedMinutes: 25 });
  });

  it('adds one Hard stretch item last for budget 60 at mastery 75', () => {
    const pool = [
      item('arr-m1', 'arrays'),
      item('arr-m2', 'arrays'),
      item('arr-h1', 'arrays', { difficulty: 'Hard', estimatedMinutes: 25 }),
    ];
    const draft = generateSession(
      req(60),
      sig({ masteryBySkill: { arrays: 75 }, progressByItem: { 'arr-h1': attempted() } }),
      pool,
    );
    expect(draft.items).toHaveLength(3);
    const stretch = draft.items.filter((i) => i.reason === 'stretch');
    expect(stretch).toHaveLength(1);
    expect(draft.items[2]).toMatchObject({
      itemId: 'arr-h1',
      difficulty: 'Hard',
      reason: 'stretch',
    });
  });

  it('relaxes down to mastered items with a warning; empty pool warns pool_exhausted', () => {
    const masteredProgress = attempted({
      attempts: 2,
      mastered: true,
      lastAttemptAt: NOW - 5 * DAY,
    });
    const relaxedDraft = generateSession(
      req(30),
      sig({
        masteryBySkill: { arrays: 95 },
        progressByItem: {
          'arr-m1': masteredProgress,
          'arr-m2': masteredProgress,
          'arr-m3': masteredProgress,
        },
      }),
      [item('arr-m1', 'arrays'), item('arr-m2', 'arrays'), item('arr-m3', 'arrays')],
    );
    expect(relaxedDraft.warnings).toStrictEqual(['relaxed_mastered', 'underfilled']);
    expect(relaxedDraft.items).toHaveLength(1);
    expect(relaxedDraft.items[0]?.reason).toBe('coverage');

    const emptyDraft = generateSession(req(30), sig(), []);
    expect(emptyDraft.items).toHaveLength(0);
    expect(emptyDraft.warnings).toStrictEqual(['pool_exhausted']);
  });

  it('enforces the per-category cap of 3 and MAX_ITEMS of 10', () => {
    const cats = ['arrays', 'graphs', 'hash-maps', 'math', 'strings'];
    const pool = cats.flatMap((cat) =>
      [1, 2, 3, 4].map((n) => item(`${cat}-${n}`, cat, { estimatedMinutes: 10 })),
    );
    const draft = generateSession(
      req(120),
      sig({
        dueReviewItemIds: ['arrays-1', 'arrays-2'],
        masteryBySkill: { arrays: 50, graphs: 50, 'hash-maps': 50, math: 50, strings: 50 },
      }),
      pool,
    );
    expect(draft.items).toHaveLength(10);
    expect(draft.totalMinutes).toBe(100);
    const byCategory = new Map<string, number>();
    for (const picked of draft.items) {
      byCategory.set(picked.categoryId, (byCategory.get(picked.categoryId) ?? 0) + 1);
    }
    expect(byCategory.get('arrays')).toBe(3);
    for (const count of byCategory.values()) expect(count).toBeLessThanOrEqual(3);
  });

  it('stretch honors the per-category cap: a category already at 3 gets no stretch', () => {
    // arrays reaches the cap of 3 via one review + two coverage picks, leaving a
    // Hard arrays item that stretch would otherwise take as a 4th arrays pick.
    const pool = [
      item('arr-rev', 'arrays', { estimatedMinutes: 12 }),
      item('arr-m1', 'arrays', { estimatedMinutes: 12 }),
      item('arr-m2', 'arrays', { estimatedMinutes: 12 }),
      item('arr-m3', 'arrays', { estimatedMinutes: 12 }),
      item('arr-h1', 'arrays', { difficulty: 'Hard', estimatedMinutes: 25 }),
    ];
    const draft = generateSession(
      req(60),
      sig({ dueReviewItemIds: ['arr-rev'], masteryBySkill: { arrays: 50 } }),
      pool,
    );
    expect(draft.items.filter((i) => i.categoryId === 'arrays')).toHaveLength(3);
    expect(draft.items.some((i) => i.reason === 'stretch')).toBe(false);
    expect(draft.items.some((i) => i.difficulty === 'Hard')).toBe(false);
    expect(draft.items[0]).toMatchObject({ itemId: 'arr-rev', reason: 'overdue_review' });
  });

  it('matches the golden vector exactly', () => {
    const golden = goldenVector as unknown as {
      request: SessionRequest;
      signals: SessionSignals;
      pool: SessionCandidate[];
      expected: SessionDraft;
    };
    expect(generateSession(golden.request, golden.signals, golden.pool)).toStrictEqual(
      golden.expected,
    );
  });

  it('mirrors the ml-rerank containment invariants (parity with the Go suite)', () => {
    const pool = [
      item('arr-due', 'arrays', { estimatedMinutes: 12 }),
      item('arr-a', 'arrays', { estimatedMinutes: 15 }),
      item('arr-b', 'arrays', { estimatedMinutes: 15 }),
      item('str-a', 'strings', { estimatedMinutes: 15 }),
      item('str-b', 'strings', { estimatedMinutes: 15 }),
    ];
    const signals = sig({
      dueReviewItemIds: ['arr-due'],
      masteryBySkill: { arrays: 50, strings: 55 },
    });

    const det = generateSession(req(60), signals, pool);
    expect(det.policyVersion).toBe('session-deterministic-v1');
    // Layout: review, arrays coverage, strings coverage, arrays coverage.
    expect(det.items.map((i) => i.categoryId)).toStrictEqual([
      'arrays',
      'arrays',
      'strings',
      'arrays',
    ]);
    const arraysCoverage = [det.items[1]?.itemId, det.items[3]?.itemId];

    // Empty map must not flip the policy or the draft.
    const emptyMap = generateSession(req(60), signals, pool, {});
    expect(emptyMap).toStrictEqual(det);

    // Nonempty-but-inapplicable map (no key matches a pool candidate) stays
    // deterministic — both policy and ordering.
    const inapplicable = generateSession(req(60), signals, pool, { 'coverage:ghost': 9 });
    expect(inapplicable).toStrictEqual(det);

    // Boosting the arrays item that came second flips only the intra-category
    // coverage order; review and strings picks are contained; policy flips.
    const boosted = arraysCoverage[1] as string;
    const ml = generateSession(req(60), signals, pool, { [`coverage:${boosted}`]: 1 });
    expect(ml.policyVersion).toBe('session-learned-rank-v1');
    expect(ml.items[0]).toStrictEqual(det.items[0]);
    expect(ml.items[2]).toStrictEqual(det.items[2]);
    expect(ml.items[1]?.itemId).toBe(boosted);
    expect(ml.items[3]?.itemId).toBe(arraysCoverage[0]);
    expect(ml.totalMinutes).toBe(det.totalMinutes);

    // Missing-key vs present-key tie behavior: a present key (even a low one)
    // outranks a missing key (treated as -inf), so the keyed item leads.
    const keyedFirst = arraysCoverage[0] as string;
    const present = generateSession(req(60), signals, pool, { [`coverage:${keyedFirst}`]: -100 });
    expect(present.policyVersion).toBe('session-learned-rank-v1');
    const presentArrays = [present.items[1]?.itemId, present.items[3]?.itemId];
    expect(presentArrays[0]).toBe(keyedFirst);
    expect(presentArrays[1]).toBe(arraysCoverage[1]);
  });

  it('matches the shared session scenarios (parity fixtures)', () => {
    const scenarios = sessionScenarios as unknown as Array<{
      name: string;
      request: SessionRequest;
      signals: SessionSignals;
      pool: SessionCandidate[];
      mlScores?: Record<string, number>;
      expected: SessionDraft;
    }>;
    const byName = new Map(scenarios.map((s) => [s.name, s]));
    // Every branch the fixtures are meant to cover must be present.
    expect([...byName.keys()].sort()).toStrictEqual(
      [
        'focus_drop_jitter',
        'ml_flip',
        'ml_inapplicable_nonempty',
        'ml_present_beats_missing',
        'relaxed_locked',
        'relaxed_recent',
        'stretch_demote_ge70',
        'stretch_demote_lt70',
      ].sort(),
    );

    for (const scenario of scenarios) {
      const got = generateSession(
        scenario.request,
        scenario.signals,
        scenario.pool,
        scenario.mlScores,
      );
      expect(got, scenario.name).toStrictEqual(scenario.expected);
    }

    const draftOf = (name: string): SessionDraft => byName.get(name)!.expected;

    // R1: relaxing recent (and only recent) admits the recent-passed items.
    expect(draftOf('relaxed_recent').warnings).toContain('relaxed_recent');

    // R2: recent stage is a no-op; the locked stage is the one that admits.
    expect(draftOf('relaxed_locked').warnings).toContain('relaxed_locked');
    expect(draftOf('relaxed_locked').warnings).not.toContain('relaxed_recent');

    // R4: focus is dropped and out-of-focus (strings) items are admitted after
    // the in-focus warmup, continuing the jitter stream.
    const r4 = draftOf('focus_drop_jitter');
    expect(r4.warnings).toContain('focus_relaxed');
    expect(r4.items[0]).toMatchObject({ categoryId: 'arrays', reason: 'warmup' });
    expect(r4.items.some((i) => i.categoryId === 'strings')).toBe(true);

    // Stretch demotion in [45,60): <70 demotes rank 2 -> Medium; >=70 keeps Hard.
    const demoted = draftOf('stretch_demote_lt70');
    const demotedStretch = demoted.items.filter((i) => i.reason === 'stretch');
    expect(demotedStretch).toHaveLength(1);
    expect(demotedStretch[0]?.difficulty).toBe('Medium');
    const kept = draftOf('stretch_demote_ge70');
    const keptStretch = kept.items.filter((i) => i.reason === 'stretch');
    expect(keptStretch).toHaveLength(1);
    expect(keptStretch[0]?.difficulty).toBe('Hard');

    // padML policy + containment across the fixtures.
    expect(draftOf('ml_flip').policyVersion).toBe('session-learned-rank-v1');
    expect(draftOf('ml_flip').items[0]).toMatchObject({ reason: 'overdue_review' });
    expect(draftOf('ml_present_beats_missing').policyVersion).toBe('session-learned-rank-v1');
    expect(draftOf('ml_inapplicable_nonempty').policyVersion).toBe('session-deterministic-v1');
    // Present key (arr-b) leads arrays coverage; inapplicable leaves natural order (arr-a first).
    const flipArrays = draftOf('ml_flip').items.filter((i) => i.categoryId === 'arrays');
    expect(flipArrays[1]?.itemId).toBe('arr-b');
    const detArrays = draftOf('ml_inapplicable_nonempty').items.filter(
      (i) => i.categoryId === 'arrays',
    );
    expect(detArrays[1]?.itemId).toBe('arr-a');
  });
});

describe('category grouping fixture', () => {
  it('stays in lockstep with the content taxonomy', () => {
    expect(categoryGrouping).toStrictEqual({
      sourceToGroup: { ...SOURCE_TO_GROUP },
      groupOrder: [...COURSE_GROUP_ORDER],
      rootCategories: [...SESSION_ROOT_CATEGORIES],
    });
  });
});
