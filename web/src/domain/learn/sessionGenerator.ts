import { COURSE_GROUP_ORDER } from '@/content/courseGrouping';
import { CATEGORY_UNLOCK_EDGES } from '@/content/taxonomy';
import type {
  SessionCandidate,
  SessionDraft,
  SessionDraftItem,
  SessionItemProgress,
  SessionReasonCode,
  SessionRequest,
  SessionSignals,
  SessionWarning,
} from '@linearbits/shared';
import { WEAK_SKILL_MASTERY_CEILING } from './recommendationSignals';

/**
 * Deterministic session generation — dual-runtime algorithm (this file + Go
 * `internal/domains/learning/learning/session_generator.go`). Pure: no clock, no RNG beyond the
 * seeded stream below, no store/shell imports. Category data
 * (COURSE_GROUP_ORDER, CATEGORY_UNLOCK_EDGES) is imported statically because
 * those content modules are side-effect-free constant data (unlike unlock.ts,
 * which reads the live catalog); the Go runtime ports the same data and
 * `__fixtures__/categoryGrouping.json` locks the two in step.
 *
 * Rounding: ONLY floor(x + 0.5) on non-negative values or integer math.
 * Math.round / math.Round are FORBIDDEN (halfway semantics differ across
 * runtimes). String order is plain code-point comparison, never locale-aware.
 */

export type SessionDifficulty = SessionDraftItem['difficulty'];

export const SESSION_BUDGET_MIN = 15;
export const SESSION_BUDGET_MAX = 120;
export const SESSION_DEFAULT_MINUTES: Record<SessionDifficulty, number> = {
  Easy: 12,
  Medium: 18,
  Hard: 25,
};
const SESSION_WARMUP_MIN_BUDGET = 25;
const SESSION_WARMUP_MAX_MINUTES = 12;
const SESSION_STRETCH_MIN_BUDGET = 45;
const SESSION_RECENT_PASS_WINDOW_MS = 259_200_000;
const SESSION_FRESHNESS_WINDOW_MS = 1_209_600_000;
const SESSION_COVERAGE_ROUNDS = 2;
const SESSION_MAX_PER_CATEGORY = 3;
const SESSION_MAX_ITEMS = 10;
export const SESSION_POLICY_DETERMINISTIC = 'session-deterministic-v1';
export const SESSION_POLICY_LEARNED = 'session-learned-rank-v1';

const CATEGORY_HAS_INCOMING = new Set(CATEGORY_UNLOCK_EDGES.map(([, to]) => to));

/** COURSE_GROUP_ORDER categories with no incoming unlock edge — cold-start entry points. */
export const SESSION_ROOT_CATEGORIES: readonly string[] = COURSE_GROUP_ORDER.filter(
  (id) => !CATEGORY_HAS_INCOMING.has(id),
);

const DIFF_RANK: Record<SessionDifficulty, number> = { Easy: 0, Medium: 1, Hard: 2 };

/** The one sanctioned rounding op — Go mirrors with math.Floor(x + 0.5). */
function floor05(x: number): number {
  return Math.floor(x + 0.5);
}

/**
 * Unicode code-point order (NOT the JS `<` operator, which compares UTF-16 code
 * units). Iterating codePointAt pairs makes supplementary-plane ids sort after
 * BMP ids in U+E000..U+FFFF, matching Go's UTF-8 byte order for valid strings
 * (UTF-8 byte-wise comparison equals code-point comparison).
 */
export function compareIds(a: string, b: string): number {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const ca = a.codePointAt(i) ?? 0;
    const cb = b.codePointAt(j) ?? 0;
    if (ca !== cb) return ca < cb ? -1 : 1;
    i += ca > 0xffff ? 2 : 1;
    j += cb > 0xffff ? 2 : 1;
  }
  if (i < a.length) return 1;
  if (j < b.length) return -1;
  return 0;
}

/** FNV-1a 32-bit over the UTF-8 bytes of `input`. */
export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.codePointAt(i) ?? 0;
    if (code > 0xffff) i += 1;
    const bytes =
      code < 0x80
        ? [code]
        : code < 0x800
          ? [0xc0 | (code >> 6), 0x80 | (code & 0x3f)]
          : code < 0x10000
            ? [0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f)]
            : [
                0xf0 | (code >> 18),
                0x80 | ((code >> 12) & 0x3f),
                0x80 | ((code >> 6) & 0x3f),
                0x80 | (code & 0x3f),
              ];
    for (const byte of bytes) {
      hash ^= byte;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return hash >>> 0;
}

/** mulberry32 PRNG — uint32 ops only; Go mirrors with wrapping uint32 arithmetic. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Exclusion = 'recent' | 'locked' | 'mastered';

interface SessionPick {
  candidate: SessionCandidate;
  reason: SessionReasonCode;
  minutes: number;
}

interface SessionRank {
  priority: number;
  sortOrder: number;
  ml: number;
  score: number;
}

function bestSessionItem(
  items: readonly SessionCandidate[],
  rank: (item: SessionCandidate) => SessionRank | undefined,
): SessionCandidate | undefined {
  let best: SessionCandidate | undefined;
  let bestRank: SessionRank | undefined;
  for (const item of items) {
    const next = rank(item);
    if (!next) continue;
    if (best && bestRank) {
      const order =
        next.priority - bestRank.priority ||
        next.sortOrder - bestRank.sortOrder ||
        bestRank.ml - next.ml ||
        bestRank.score - next.score ||
        compareIds(item.itemId, best.itemId);
      if (order >= 0) continue;
    }
    best = item;
    bestRank = next;
  }
  return best;
}

export function generateSession(
  req: SessionRequest,
  signals: SessionSignals,
  pool: readonly SessionCandidate[],
  mlScores?: Record<string, number>,
): SessionDraft {
  const warnings: SessionWarning[] = [];

  // Step 0 — normalize.
  const budget = Math.min(SESSION_BUDGET_MAX, Math.max(SESSION_BUDGET_MIN, req.budgetMinutes));
  if (budget !== req.budgetMinutes) warnings.push('budget_clamped');
  const knownCategories = new Set<string>(COURSE_GROUP_ORDER);
  let focus: string[] | undefined;
  if (req.focusCategories && req.focusCategories.length > 0) {
    const kept: string[] = [];
    for (const id of req.focusCategories) {
      if (knownCategories.has(id) && !kept.includes(id)) kept.push(id);
    }
    if (kept.length === 0) warnings.push('focus_unknown');
    else focus = kept;
  }

  const slack = Math.min(5, floor05(budget / 10));
  const fillTarget = floor05(0.9 * budget);
  const reviewCap = Math.floor(0.4 * budget);
  const halfBudget = Math.floor(0.5 * budget);
  const targetK = Math.min(6, Math.max(1, Math.floor(budget / 30) + 1));

  const diffOf = (c: SessionCandidate): SessionDifficulty => c.difficulty ?? 'Medium';
  const minutesOf = (c: SessionCandidate): number => {
    const est = c.estimatedMinutes;
    return typeof est === 'number' && Number.isFinite(est) && est >= 1
      ? floor05(est)
      : SESSION_DEFAULT_MINUTES[diffOf(c)];
  };

  // Step 1 — exclusions (pool arrives published + kind=problem; focus filters everything).
  const progressOf = (id: string): SessionItemProgress | undefined => signals.progressByItem[id];
  const masteredOf = (id: string): boolean => progressOf(id)?.mastered === true;
  const recentPassOf = (id: string): boolean => {
    const progress = progressOf(id);
    return (
      progress?.lastAttemptAt !== undefined &&
      req.now - progress.lastAttemptAt <= SESSION_RECENT_PASS_WINDOW_MS &&
      progress.lastCorrect === true
    );
  };
  const exclusionsOf = (c: SessionCandidate): Exclusion[] => {
    const flags: Exclusion[] = [];
    if (recentPassOf(c.itemId)) flags.push('recent');
    if (c.prereqItemIds.some((p) => !masteredOf(p))) flags.push('locked');
    if (masteredOf(c.itemId)) flags.push('mastered');
    return flags;
  };
  const inFocus = (c: SessionCandidate): boolean =>
    focus === undefined || focus.includes(c.categoryId);
  const strictEligible = (items: readonly SessionCandidate[]): SessionCandidate[] =>
    items.filter((c) => exclusionsOf(c).length === 0);

  let scope = focus ? pool.filter(inFocus) : pool;
  let masteryBaseline = strictEligible(scope);

  // Step 2 — jitter pre-assignment: the ONLY RNG consumption, itemId-ascending.
  const rng = mulberry32(fnv1a32(req.seed));
  const jitter = new Map<string, number>();
  const assignJitter = (items: readonly SessionCandidate[]): void => {
    for (const c of [...items].sort((a, b) => compareIds(a.itemId, b.itemId))) {
      if (!jitter.has(c.itemId)) jitter.set(c.itemId, rng());
    }
  };
  assignJitter(scope);

  // Step 3 — signals.
  const itemMasteryOf = (c: SessionCandidate): number => {
    if (c.skillIds.length === 0) return 50;
    let sum = 0;
    for (const skillId of c.skillIds) sum += signals.masteryBySkill[skillId] ?? 50;
    return sum / c.skillIds.length;
  };
  const catMasteryMemo = new Map<string, number | undefined>();
  const catMasteryOf = (categoryId: string): number | undefined => {
    if (catMasteryMemo.has(categoryId)) return catMasteryMemo.get(categoryId);
    let value = signals.masteryBySkill[categoryId];
    if (value === undefined) {
      const members = masteryBaseline.filter((c) => c.categoryId === categoryId);
      if (members.length > 0) {
        let sum = 0;
        for (const member of members) sum += itemMasteryOf(member);
        value = floor05(sum / members.length);
      }
    }
    catMasteryMemo.set(categoryId, value);
    return value;
  };

  let coldStart = signals.dueReviewItemIds.length === 0;
  if (coldStart) {
    for (const key of Object.keys(signals.progressByItem)) {
      if ((signals.progressByItem[key]?.attempts ?? 0) > 0) {
        coldStart = false;
        break;
      }
    }
  }

  const attemptedCategories = new Set<string>();
  for (const c of pool) {
    if ((progressOf(c.itemId)?.attempts ?? 0) > 0) attemptedCategories.add(c.categoryId);
  }

  const computeCats = (eligibleNow: readonly SessionCandidate[]): string[] => {
    if (focus) return focus;
    const present = new Set<string>();
    for (const c of eligibleNow) present.add(c.categoryId);
    if (coldStart) {
      return SESSION_ROOT_CATEGORIES.filter((id) => present.has(id)).slice(0, targetK);
    }
    const entries = [...present].map((id) => ({ id, mastery: catMasteryOf(id) }));
    const weak = entries
      .filter(
        (e): e is { id: string; mastery: number } =>
          e.mastery !== undefined && e.mastery < WEAK_SKILL_MASTERY_CEILING,
      )
      .sort((a, b) => a.mastery - b.mastery || compareIds(a.id, b.id))
      .map((e) => e.id);
    const inProgress = entries
      .filter(
        (e): e is { id: string; mastery: number } =>
          e.mastery !== undefined &&
          e.mastery >= WEAK_SKILL_MASTERY_CEILING &&
          attemptedCategories.has(e.id),
      )
      .sort((a, b) => a.mastery - b.mastery || compareIds(a.id, b.id))
      .map((e) => e.id);
    const frontier = COURSE_GROUP_ORDER.filter(
      (id) => present.has(id) && !attemptedCategories.has(id),
    );
    const ordered: string[] = [];
    for (const id of [...weak, ...inProgress, ...frontier]) {
      if (!ordered.includes(id)) ordered.push(id);
    }
    return ordered.slice(0, targetK);
  };

  const targetDiffOf = (categoryId: string): SessionDifficulty => {
    if (coldStart) return 'Easy';
    const mastery = catMasteryOf(categoryId);
    return mastery === undefined || mastery < 40 ? 'Easy' : 'Medium';
  };

  const freshnessOf = (id: string): number => {
    const progress = progressOf(id);
    if (!progress || progress.attempts === 0) return 1.0;
    if (
      progress.lastAttemptAt === undefined ||
      req.now - progress.lastAttemptAt > SESSION_FRESHNESS_WINDOW_MS
    ) {
      return 0.6;
    }
    return 0.2;
  };

  const scoreOf = (c: SessionCandidate, target: SessionDifficulty): number => {
    const need = 1.0 - itemMasteryOf(c) / 100.0;
    const delta = Math.abs(DIFF_RANK[diffOf(c)] - DIFF_RANK[target]);
    const diffFit = delta === 0 ? 1.0 : delta === 1 ? 0.5 : 0.0;
    // Spec-mandated association order — keep identical in Go for float64 parity.
    const needAndFit = 0.45 * need + 0.25 * diffFit;
    const withFreshness = needAndFit + 0.2 * freshnessOf(c.itemId);
    return withFreshness + 0.1 * (jitter.get(c.itemId) ?? 0);
  };

  // 'learned' must mean a score was actually applicable: at least one
  // "coverage:"+itemId key matches a pool candidate. A nonempty-but-inapplicable
  // map leaves ordering (and therefore the policy) deterministic. Computed once
  // over the constructed pool; Go mirrors this exactly.
  const mlUsed =
    mlScores !== undefined && pool.some((c) => mlScores[`coverage:${c.itemId}`] !== undefined);

  // Step 4 — greedy fill.
  const picked: SessionPick[] = [];
  const pickedIds = new Set<string>();
  const perCategory = new Map<string, number>();
  let total = 0;
  const fits = (minutes: number): boolean => total + minutes <= budget + slack;
  const admit = (candidate: SessionCandidate, reason: SessionReasonCode): void => {
    const minutes = minutesOf(candidate);
    picked.push({ candidate, reason, minutes });
    pickedIds.add(candidate.itemId);
    perCategory.set(candidate.categoryId, (perCategory.get(candidate.categoryId) ?? 0) + 1);
    total += minutes;
  };

  let working = masteryBaseline;
  let cats = computeCats(working);

  // Phase A — warmup.
  if (budget >= SESSION_WARMUP_MIN_BUDGET) {
    const dueIds = new Set(signals.dueReviewItemIds);
    const best = bestSessionItem(working, (c) => {
      const minutes = minutesOf(c);
      if (
        diffOf(c) !== 'Easy' ||
        minutes > SESSION_WARMUP_MAX_MINUTES ||
        dueIds.has(c.itemId) ||
        !fits(minutes)
      )
        return undefined;
      return {
        priority: cats.length && c.categoryId !== cats[0] ? 1 : 0,
        sortOrder: coldStart ? c.sortOrder : 0,
        ml: 0,
        score: coldStart ? 0 : scoreOf(c, targetDiffOf(c.categoryId)),
      };
    });
    if (best) admit(best, 'warmup');
  }

  // Phase B — due reviews (ignore mastered/recentPass/locked; first pick is budget-only).
  const scopeById = new Map<string, SessionCandidate>();
  if (signals.dueReviewItemIds.length) {
    for (const c of scope) scopeById.set(c.itemId, c);
  }
  let reviewMinutes = 0;
  for (const itemId of signals.dueReviewItemIds) {
    if (total >= fillTarget || picked.length >= SESSION_MAX_ITEMS) break;
    const candidate = scopeById.get(itemId);
    if (!candidate || pickedIds.has(itemId)) continue;
    const minutes = minutesOf(candidate);
    if (!fits(minutes)) continue;
    if (reviewMinutes > 0 && reviewMinutes + minutes > reviewCap) continue;
    admit(candidate, 'overdue_review');
    reviewMinutes += minutes;
  }

  // Phase C — coverage rounds.
  const bestCoverage = (categoryId: string, stretchRank?: number) => {
    const target = targetDiffOf(categoryId);
    return bestSessionItem(working, (c) => {
      if (c.categoryId !== categoryId || pickedIds.has(c.itemId) || !fits(minutesOf(c)))
        return undefined;
      if (stretchRank !== undefined && DIFF_RANK[diffOf(c)] !== stretchRank) return undefined;
      if (coldStart) {
        return { priority: DIFF_RANK[diffOf(c)], sortOrder: c.sortOrder, ml: 0, score: 0 };
      }
      return {
        priority: 0,
        sortOrder: 0,
        ml: mlScores?.[`coverage:${c.itemId}`] ?? Number.NEGATIVE_INFINITY,
        score: scoreOf(c, target),
      };
    });
  };
  const coverageFill = (): void => {
    for (let round = 0; round < SESSION_COVERAGE_ROUNDS; round += 1) {
      for (const categoryId of cats) {
        if (total >= fillTarget || picked.length >= SESSION_MAX_ITEMS) return;
        if ((perCategory.get(categoryId) ?? 0) >= SESSION_MAX_PER_CATEGORY) continue;
        const choice = bestCoverage(categoryId);
        if (!choice) continue;
        // Cold start has zero evidence: catMastery is the all-defaults mean (50,
        // <80), which would mislabel fresh coverage as 'weak_skill'. Force
        // 'coverage' so first-session badges stay warmup/coverage only.
        const mastery = catMasteryOf(categoryId);
        const reason: SessionReasonCode =
          !coldStart && mastery !== undefined && mastery < WEAK_SKILL_MASTERY_CEILING
            ? 'weak_skill'
            : 'coverage';
        admit(choice, reason);
      }
    }
  };
  coverageFill();

  // Relaxation ladder — cumulative; an item re-enters only once ALL of its
  // exclusion flags are relaxed. A stage warns (and re-runs C over recomputed
  // active cats) only when it actually admits new candidates.
  if (total < halfBudget) {
    const relaxed = new Set<Exclusion>();
    const ladder: Array<{ flag: Exclusion; warning: SessionWarning }> = [
      { flag: 'recent', warning: 'relaxed_recent' },
      { flag: 'locked', warning: 'relaxed_locked' },
      { flag: 'mastered', warning: 'relaxed_mastered' },
    ];
    for (const stage of ladder) {
      if (total >= halfBudget) break;
      relaxed.add(stage.flag);
      if (working.length === scope.length) continue;
      const expanded = scope.filter((c) => exclusionsOf(c).every((flag) => relaxed.has(flag)));
      if (expanded.length === working.length) continue;
      warnings.push(stage.warning);
      working = expanded;
      cats = computeCats(working);
      coverageFill();
    }
    if (total < halfBudget && focus !== undefined) {
      const added = pool.filter((c) => !inFocus(c));
      if (added.length > 0) {
        warnings.push('focus_relaxed');
        // Continue the same RNG stream for the newly visible items, itemId asc.
        assignJitter(added);
        focus = undefined;
        scope = pool;
        masteryBaseline = strictEligible(scope);
        catMasteryMemo.clear();
        working = scope.filter((c) => exclusionsOf(c).every((flag) => relaxed.has(flag)));
        cats = computeCats(working);
        coverageFill();
      }
    }
  }

  // Phase D — at most one stretch.
  if (
    budget >= SESSION_STRETCH_MIN_BUDGET &&
    total < fillTarget &&
    picked.length < SESSION_MAX_ITEMS &&
    !coldStart
  ) {
    let maxPickedRank = -1;
    for (const pick of picked) {
      maxPickedRank = Math.max(maxPickedRank, DIFF_RANK[diffOf(pick.candidate)]);
    }
    let stretchRank = Math.min(maxPickedRank + 1, 2);
    if (stretchRank === 2 && budget < 60) {
      let maxCatMastery: number | undefined;
      for (const categoryId of cats) {
        const mastery = catMasteryOf(categoryId);
        if (mastery !== undefined && (maxCatMastery === undefined || mastery > maxCatMastery)) {
          maxCatMastery = mastery;
        }
      }
      if (maxCatMastery === undefined || maxCatMastery < 70) stretchRank = 1;
    }
    const orderedCats = cats
      .map((id) => ({ id, mastery: catMasteryOf(id) }))
      .filter((e): e is { id: string; mastery: number } => e.mastery !== undefined)
      .sort((a, b) => b.mastery - a.mastery || compareIds(a.id, b.id));
    for (const { id } of orderedCats) {
      // Stretch is coverage-driven, so it honours the per-category cap (unlike
      // Phase B reviews, which are review-driven and intentionally exempt).
      if ((perCategory.get(id) ?? 0) >= SESSION_MAX_PER_CATEGORY) continue;
      const choice = bestCoverage(id, stretchRank);
      if (choice) {
        admit(choice, 'stretch');
        break;
      }
    }
  }

  // Step 5 — degenerate fallback, warnings, ordering, output.
  if (picked.length === 0 && scope.length > 0) {
    const cheapest = bestSessionItem(scope, (c) => ({
      priority: minutesOf(c),
      sortOrder: 0,
      ml: 0,
      score: 0,
    }));
    if (cheapest) {
      admit(cheapest, 'coverage');
      if (total > budget + slack) warnings.push('overflow');
    }
  }
  if (picked.length === 0) warnings.push('pool_exhausted');
  else if (total < fillTarget) warnings.push('underfilled');

  const warmupPicks = picked.filter((p) => p.reason === 'warmup');
  const reviewPicks = picked.filter((p) => p.reason === 'overdue_review');
  const coveragePicks = picked
    .filter((p) => p.reason === 'weak_skill' || p.reason === 'coverage')
    .sort((a, b) => DIFF_RANK[diffOf(a.candidate)] - DIFF_RANK[diffOf(b.candidate)]);
  const stretchPicks = picked.filter((p) => p.reason === 'stretch');

  const items: SessionDraftItem[] = [
    ...warmupPicks,
    ...reviewPicks,
    ...coveragePicks,
    ...stretchPicks,
  ].map((p) => ({
    itemId: p.candidate.itemId,
    categoryId: p.candidate.categoryId,
    difficulty: diffOf(p.candidate),
    estimatedMinutes: p.minutes,
    reason: p.reason,
  }));

  const categoryCoverage: Array<{ categoryId: string; count: number }> = [];
  for (const item of items) {
    const entry = categoryCoverage.find((row) => row.categoryId === item.categoryId);
    if (entry) entry.count += 1;
    else categoryCoverage.push({ categoryId: item.categoryId, count: 1 });
  }

  return {
    policyVersion: mlUsed ? SESSION_POLICY_LEARNED : SESSION_POLICY_DETERMINISTIC,
    seed: req.seed,
    budgetMinutes: budget,
    totalMinutes: total,
    items,
    categoryCoverage,
    warnings,
  };
}
